import { request } from "./network.ts";
import type { DB } from "./index.ts";

const focus =
  /\b(devops|web application development|mobile app(?:lication)? development|développement web|web development|api integration|drupal developers|backend development|full.stack|cloud infrastructure|mobile application|application development|business automation)\b/i;
function compact(date: Date) {
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}
export function tender(row: any, today: string) {
  const id = row["publication-number"];
  const first = (obj: any) => obj?.eng ?? Object.values(obj ?? {})[0];
  const names = first(row["buyer-name"]);
  const title = row["notice-title"]?.eng;
  const descriptions = first(row["description-lot"]);
  const published = row["publication-date"]?.slice(0, 10);
  const dates = row["deadline-receipt-tender-date-lot"]
    ?.map((d: string) => d.slice(0, 10))
    .sort();
  const deadline = dates?.[0];
  if (
    !/^\d{1,9}-\d{4}$/.test(id) ||
    typeof title !== "string" ||
    !Array.isArray(names) ||
    new Set(names).size !== 1 ||
    !names[0]?.trim() ||
    !Array.isArray(descriptions) ||
    !/^\d{4}-\d\d-\d\d$/.test(deadline) ||
    deadline <= today ||
    !published ||
    published > today
  )
    return null;
  const body = descriptions
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/\S+@\S+/g, "[private]");
  const hit = focus.exec(body);
  if (!hit && !focus.test(title)) return null;
  const start = Math.max(0, (hit?.index || 0) - 90);
  const site = row["buyer-internet-address"]?.[0];
  return {
    id,
    buyer: names[0].trim().slice(0, 200),
    country: row["buyer-country"]?.[0] || null,
    title: title.slice(0, 500),
    deadline,
    published,
    site: /^https:\/\//i.test(site) ? site : null,
    excerpt: body.slice(start, start + 700),
  };
}
export async function scan(db: DB, j: any) {
  const now = new Date(),
    day = 86400000;
  const query =
    'classification-cpv IN (72000000) AND (FT ~ "web application" OR FT ~ "mobile app" OR FT ~ "DevOps" OR FT ~ "API integration" OR FT ~ "application development" OR FT ~ "web development" OR FT ~ "cloud infrastructure" OR FT ~ "full stack") AND deadline-receipt-tender-date-lot >= ' +
    compact(new Date(+now + day)) +
    " AND publication-date >= " +
    compact(new Date(+now - 30 * day)) +
    " AND notice-type IN (cn-standard)";
  const r = await request("https://api.ted.europa.eu/v3/notices/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      fields: [
        "publication-number",
        "notice-title",
        "buyer-name",
        "buyer-country",
        "description-lot",
        "deadline-receipt-tender-date-lot",
        "publication-date",
        "buyer-internet-address",
      ],
      page: 1,
      limit: 50,
      scope: "ACTIVE",
    }),
  });
  if (!r.ok) throw Error("HTTP " + r.status);
  if (Number(r.headers.get("content-length")) > 2500000) throw Error();
  const { notices } = (await r.json()) as any;
  if (!Array.isArray(notices) || notices.length > 50) throw Error();
  const hits = notices
    .map((x) => tender(x, now.toISOString().slice(0, 10)))
    .filter(Boolean)
    .sort((a, b) => b!.published.localeCompare(a!.published));
  const buyers = new Set<string>();
  const batch = hits.filter((x) => {
    const k = x!.buyer.toLowerCase();
    if (buyers.has(k)) return false;
    buyers.add(k);
    return true;
  });
  await db`with active as (select id from radar_queue where id=${j.id} and state='running' and attempt=${j.attempt} for update),
incoming as (select t.* from active cross join jsonb_to_recordset(${JSON.stringify(batch)}::jsonb) t(id text,buyer text,country text,title text,deadline date,published date,site text,excerpt text)),
saved as (insert into radar_tenders(notice,buyer,country,title,deadline,published,site,excerpt) select id,buyer,country,title,deadline,published,site,excerpt from incoming
 on conflict(notice) do update set checked=now(),analysis=case when radar_tenders.excerpt=excluded.excerpt then radar_tenders.analysis end,deadline=excluded.deadline,excerpt=excluded.excerpt returning (xmax=0) fresh),
counts as (select count(*) filter(where fresh) added from saved)
update radar_queue set state='complete',result=jsonb_build_object('received',${notices.length}::int,'eligible',${hits.length}::int,'added',counts.added,'duplicates',${hits.length}::int-counts.added) from counts where id in(select id from active)`;
}

// Never promote an interpretation lacking a supporting phrase in the selected passage.
export function supportedScope(scope: string, quote: string) {
  const supported: Record<string, RegExp> = {
    development:
      /develop|d�velopp|desenvolv|entwickl|programmi|software creation|cod(e|ing)/i,
    infrastructure:
      /infrastr|devops|cloud|hosting|kubernetes|server|container|network/i,
    consulting: /consult|conseil|beratung|advisory|consultoria/i,
  };
  return Object.hasOwn(supported, scope) && supported[scope].test(quote)
    ? scope
    : "unknown";
}
