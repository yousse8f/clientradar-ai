import { z } from "zod";
import type { DB } from "./index.ts";
import { fail, reply } from "./platform.ts";
import { reason, retryDelay, sourceJson } from "./network.ts";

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
          country: property,
          site: property,
          start: property,
          kind: property,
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
  const query = `SELECT ?org ?orgLabel ?country ?site ?start ?kind WHERE {
    BIND(wd:${country} AS ?country)
    BIND(wd:${kind} AS ?kind)
    ?org wdt:P31 wd:${kind}; wdt:P17 wd:${country}; wdt:P856 ?site; wdt:P571 ?start .
    FILTER(?start >= "2016-01-01T00:00:00Z"^^xsd:dateTime)
    FILTER NOT EXISTS { ?org wdt:P576 ?closed }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  } LIMIT 30 OFFSET ${(Math.floor(cycle / (countries.length * 2)) % 4) * 30}`;
  const url = new URL("https://query.wikidata.org/sparql");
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
    const entity = identifier(row.org.value),
      country = identifier(row.country.value);
    if (
      !entity ||
      !country ||
      !regions[region].some((id) => id === country) ||
      row.orgLabel.value === entity
    )
      continue;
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
      identifier(row.kind.value) === "Q129238" ||
      found.get(key)?.startup_evidence === true;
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
        startup_evidence=excluded.startup_evidence,founded=excluded.founded,observed=now() returning entity)
    update public.company_discovery_runs set state='complete',count=(select count(*) from imported),
      failure=null,updated=now() where slot in(select slot from fence)`;
  } catch (error) {
    await db`update public.company_discovery_runs set state=case when attempt>=3 then 'failed' else 'retry' end,
      updated=now(), failure=${reason(error)},lease=now()+make_interval(secs=>${retryDelay(error, run.attempt)})
      where slot=${run.slot} and attempt=${run.attempt} and state='running'`;
  }
}

export async function companyDirectory(request: Request, db: DB) {
  if (request.method !== "GET") return fail(405, "method");
  const filter = new URL(request.url).searchParams.get("region");
  const selected = group.safeParse(filter);
  if (filter && !selected.success) return fail(422, "region");
  const region = selected.success ? selected.data : null;
  const companies =
    await db`select distinct on(entity) entity,region,country,name,website,source,founded,startup_evidence,observed,
    (select count(*)::int from opportunities o join companies c on c.id=o.company
      where c.domain=split_part(company_discovery.website,'/',3) and o.listed=1 and o.seen::timestamptz>now()-interval '7 days') active_jobs
    from public.company_discovery where (${region}::text is null or region=${region})
    order by entity,observed desc limit 50`;
  const coverage =
    await db`select region,count(distinct entity)::int companies,count(distinct country)::int countries,max(observed) observed
    from public.company_discovery group by region order by region`;
  const [latest] =
    await db`select region,state,count,failure,updated from public.company_discovery_runs order by slot desc limit 1`;
  return reply({ companies, coverage, latest: latest ?? null });
}
