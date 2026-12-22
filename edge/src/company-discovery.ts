import { z } from "zod";
import type { DB } from "./index.ts";
import { fail, reply } from "./platform.ts";
import { reason, sourceJson } from "./network.ts";
import { sourceDelay } from "./source-health.ts";

export const regions = {
  US: ["Q30"],
  UK: ["Q145"],
  EU: [
    "Q183",
    "Q142",
    "Q38",
    "Q29",
    "Q45",
    "Q55",
    "Q36",
    "Q27",
    "Q33",
    "Q34",
    "Q35",
    "Q31",
    "Q40",
    "Q32",
    "Q41",
    "Q229",
    "Q233",
    "Q219",
    "Q218",
    "Q214",
    "Q215",
    "Q224",
    "Q213",
    "Q37",
    "Q211",
    "Q191",
    "Q28",
  ],
  Europe: [
    "Q20",
    "Q39",
    "Q189",
    "Q212",
    "Q403",
    "Q225",
    "Q228",
    "Q236",
    "Q222",
    "Q217",
    "Q221",
    "Q1246",
    "Q237",
    "Q238",
    "Q21197",
  ],
  CA: ["Q16"],
  AU: ["Q408"],
  NZ: ["Q664"],
} as const;

const group = z.enum(["US", "UK", "EU", "Europe", "CA", "AU", "NZ"]);
const property = z.object({ value: z.string() });
const response = z.object({
  results: z.object({
    bindings: z
      .array(
        z.object({
          org: property,
          orgLabel: property,
          site: property,
          start: property,
        }),
      )
      .max(60),
  }),
});

function identifier(url: string) {
  return url.match(/^https?:\/\/www\.wikidata\.org\/entity\/(Q[1-9]\d*)$/)?.[1];
}

export async function discoverCompanies(
  region: keyof typeof regions,
  cycle = 0,
) {
  const countries = regions[region];
  const country = countries[cycle % countries.length];
  const kind =
    Math.floor(cycle / countries.length) % 2 === 0 ? "Q4830453" : "Q129238";
  const query = `SELECT ?org ?orgLabel ?site ?start WHERE {
    ?org wdt:P31 wd:${kind}; wdt:P17 wd:${country}; wdt:P856 ?site; wdt:P571 ?start .
    FILTER(?start >= "2016-01-01T00:00:00Z"^^xsd:dateTime)
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  } LIMIT 10${Math.floor(cycle / (countries.length * 2)) % 4 ? " OFFSET " + (Math.floor(cycle / (countries.length * 2)) % 4) * 10 : ""}`;
  const url = new URL("https://query-main.wikidata.org/sparql");
  url.search = new URLSearchParams({ query, format: "json" }).toString();
  const payload = response.parse(
    await sourceJson(
      url.href,
      {
        headers: {
          Accept: "application/sparql-results+json",
          "User-Agent":
            "ClientRadar/1.0 (https://github.com/yousse8f/clientradar-ai)",
        },
      },
      160000,
    ),
  );
  const found = new Map<
    string,
    {
      entity: string;
      country: string;
      region: string;
      name: string;
      website: string;
      source: string;
      founded: number;
      startup_evidence: boolean;
    }
  >();
  for (const row of payload.results.bindings) {
    const entity = identifier(row.org.value);
    if (!entity || row.orgLabel.value === entity) continue;
    let website: URL;
    try {
      website = new URL(row.site.value);
    } catch {
      continue;
    }
    if (
      website.protocol !== "https:" ||
      website.username ||
      website.password ||
      website.port ||
      !website.hostname.includes(".")
    )
      continue;
    const founded = Number(row.start.value.slice(0, 4));
    if (
      !Number.isInteger(founded) ||
      founded < 2016 ||
      founded > new Date().getUTCFullYear()
    )
      continue;
    const key = entity + ":" + country;
    const verified =
      kind === "Q129238" || found.get(key)?.startup_evidence === true;
    found.set(key, {
      entity,
      country,
      region,
      name: row.orgLabel.value.trim().slice(0, 200),
      website: website.origin,
      source: "https://www.wikidata.org/wiki/" + entity,
      founded,
      startup_evidence: verified,
    });
  }
  return [...found.values()].filter((row) => row.name);
}

export async function companyIntake(db: DB) {
  const day = Math.floor(Date.now() / 86400000);
  const region = Object.keys(regions)[
    day % Object.keys(regions).length
  ] as keyof typeof regions;
  await db`update public.company_discovery_runs set state='failed',failure='lease_expired',updated=now()
    where state='running' and lease<=now() and (attempt>=3 or slot<(now() at time zone 'UTC')::date)`;
  const [run] =
    await db`insert into public.company_discovery_runs(slot,region,state,lease)
    values((now() at time zone 'UTC')::date,${region},'running',now()+interval '3 minutes')
    on conflict(slot) do update set state='running',lease=now()+interval '3 minutes',
      attempt=company_discovery_runs.attempt+1,updated=now()
    where company_discovery_runs.state in ('running','retry') and company_discovery_runs.attempt<3
      and company_discovery_runs.lease<=now() returning slot,attempt`;
  if (!run) return;
  try {
    const found = await discoverCompanies(
      region,
      Math.floor(day / Object.keys(regions).length),
    );
    await db`with fence as (select slot from public.company_discovery_runs where slot=${run.slot}
      and attempt=${run.attempt} and state='running' and lease>now() for update),
    imported as (
      insert into public.company_discovery(entity,country,region,name,website,source,founded,startup_evidence)
      select x.* from fence cross join jsonb_to_recordset(${JSON.stringify(found)}::jsonb)
        as x(entity text,country text,region text,name text,website text,source text,founded integer,startup_evidence boolean)
      on conflict(entity,country) do update set name=excluded.name,website=excluded.website,
        startup_evidence=company_discovery.startup_evidence OR excluded.startup_evidence,founded=excluded.founded,observed=now() returning entity)
    update public.company_discovery_runs set state='complete',count=(select count(*) from imported),
      failure=null,updated=now() where slot in(select slot from fence)`;
  } catch (error) {
    await db`update public.company_discovery_runs set state=case when attempt>=3 then 'failed' else 'retry' end,
      updated=now(), failure=${reason(error)},lease=now()+make_interval(secs=>${sourceDelay("registry", error, run.attempt)})
      where slot=${run.slot} and attempt=${run.attempt} and state='running'`;
  }
}

export async function companyDirectory(request: Request, db: DB) {
  if (request.method !== "GET") return fail(405, "method");
  const filter = new URL(request.url).searchParams.get("region");
  const selected = group.safeParse(filter);
  if (filter && !selected.success) return fail(422, "region");
  const region = selected.success ? selected.data : null;
  const companies = await db`with registry as (
      select distinct on(entity) * from public.company_discovery
      where (${region}::text is null or region=${region}) order by entity,observed desc
    ), directory as (
      select 'employer:'||c.id entity,v.region,v.country,c.name,c.website,v.careers source,null::int founded,
        false startup_evidence,v.checked observed,true verified,c.id employer,
        c.facts->>'description' description,c.facts->>'industry' industry
      from public.verified_employers v join companies c on c.id=v.company
      where (${region}::text is null or v.region=${region})
      union all
      select d.entity,d.region,d.country,d.name,d.website,d.source,d.founded,d.startup_evidence,d.observed,false,
        c.id,null,null from registry d left join companies c on c.domain=regexp_replace(split_part(d.website,'/',3),'^www[.]','')
      where not exists(select 1 from public.verified_employers v where v.company=c.id)
    )
    select d.*,(select count(*)::int from opportunities o
      where o.company=d.employer and o.listed=1 and o.seen::timestamptz>now()-interval '7 days') active_jobs,
      (select jsonb_agg(jsonb_build_object('address',p.address,'role',p.role,'source',p.source,'status',p.status,'checked',p.checked))
       from public.company_channels p where p.company=d.employer and p.checked>now()-interval '30 days') contacts
    from directory d order by verified desc,observed desc,entity limit 100`;
  const coverage =
    await db`select region,count(distinct entity)::int companies,count(distinct country)::int countries,max(observed) observed
    from public.company_discovery group by region order by region`;
  const [latest] =
    await db`select region,state,count,failure,updated from public.company_discovery_runs order by slot desc limit 1`;
  const [community] =
    await db`select count(distinct domain)::int leads,max(observed) observed from public.public_hiring_leads where posted>now()-interval '40 days'`;
  return reply({ companies, coverage, latest: latest ?? null, community });
}
