import { supportedScope } from "./tenders.ts";
import { neon } from "@neondatabase/serverless";
import { auth, owner } from "./auth.ts";
import { discover, enqueue, qualify, rescore } from "./jobs.ts";
export type Env = {
  DATABASE_URL: string;
  AUTH_URL: string;
  OWNER_ID: string;
  OWNER_EMAIL: string;
  GROQ_KEY?: string;
  AI: Ai;
  AUTH_LIMIT: RateLimit;
};
export type DB = ReturnType<typeof neon<false, false>>;
function connect(env: Env) {
  const u = new URL(env.DATABASE_URL);
  if (
    !u.hostname.endsWith(".neon.tech") ||
    !["postgresql:", "postgres:"].includes(u.protocol)
  )
    throw Error();
  return neon(env.DATABASE_URL);
}
function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
// Attribute only complete employer statements from a published listing.
export function research(rows: Record<string, any>[]) {
  return rows.map(({ publication, ...company }) => {
    if (company.description || !publication?.body || !company.name)
      return company;
    const escaped = company.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const sentence = publication.body.match(
      new RegExp(
        "(?:^|\\s)(" +
          escaped +
          "(?:, [^,.]{3,65},)? (?:is|provides|builds|offers|develops|operates|enables) [^.!?@]{15,340}[.!?])(?:\\s|$)",
        "i",
      ),
    )?.[1];
    if (!sentence) return company;
    return {
      ...company,
      description: sentence,
      source: publication.url,
      collected: publication.created,
    };
  });
}
function publicTenders(rows: Record<string, any>[]) {
  return rows.map((row) => {
    if (row.analysis)
      row.analysis.scope = supportedScope(
        row.analysis.scope,
        row.analysis.quote,
      );
    return row;
  });
}
export async function api(
  req: Request,
  db: DB,
  env: Env,
  ctx: ExecutionContext,
) {
  const url = new URL(req.url),
    route = url.pathname.slice(5),
    arg = url.searchParams;
  const [guard] = await db`select count(*)::int n,min(id) first_id from users`;
  if (guard.n !== 1 || guard.first_id !== 1) return json(null, 403);
  if (req.method === "GET") {
    if (route === "profile")
      return json(
        (await db`select details from profiles where owner=1`)[0].details || {},
      );
    if (route === "summary") {
      const [metrics] =
        await db`select (select count(distinct lower(buyer))::int from radar_tenders where deadline>current_date and checked>now()-interval '7 days') tenders,count(distinct company)::int companies,count(*)::int records,
count(*) filter(where fit->>'decision'='Rejected')::int rejected,
count(*) filter(where fit is null)::int pending,
count(*) filter(where fit->>'confidence'='Documented')::int documented,
count(*) filter(where analysis->>'decision'='support' and listed=1 and seen::timestamptz>now()-interval '7 days' and status<>'Archived' and category in ('request','freelance'))::int leads,
count(*) filter(where analysis->>'decision'='support' and listed=1 and seen::timestamptz>now()-interval '7 days' and status<>'Archived' and category='job')::int jobs
from opportunities o left join radar_fit f on f.opportunity=o.id and revision=(select revision from radar_control)`;
      const [system] = await db`select *,
(select count(*)::int from radar_queue where slot>now()-interval '24 hours') slots,
(select count(*)::int from radar_queue where slot>now()-interval '24 hours' and state='failed') failed,
(select round(100.0*sum((result->>'duplicates')::int)/nullif(sum((result->>'eligible')::int),0),1) from radar_queue where slot>now()-interval '24 hours' and result?'eligible') duplicate_percent,
(select count(*) from radar_usage where started>now()-interval '24 hours')::int calls,(select count(*) from radar_usage where status='error' and started>now()-interval '24 hours')::int errors,(select sum(tokens) from radar_usage where started>now()-interval '24 hours') tokens,
(select failure from radar_usage order by id desc limit 1) failure,(select remaining from radar_usage order by id desc limit 1) remaining from radar_control`;
      const queue =
        await db`select q.*,coalesce(s.board,'EU � TED') board from radar_queue q left join sources s on s.id=q.source order by q.id desc limit 20`;
      const sources =
        await db`select board,checked from sources where enabled=1 and kind='greenhouse' order by checked nulls first limit 30`;
      return json({
        metrics,
        system,
        queue,
        sources,
        email: env.OWNER_EMAIL,
        provider: env.GROQ_KEY ? "Groq" : "Workers AI",
      });
    }
    const offset = Math.min(
        100000,
        Math.abs(parseInt(arg.get("offset") || "0") || 0),
      ),
      search = "%" + (arg.get("q") || "").slice(0, 90) + "%";
    if (route === "tenders")
      return json(
        publicTenders(
          await db`select * from (select distinct on(lower(buyer)) notice id,buyer name,country,title,deadline::text,published::text,site website,excerpt,checked,analysis,note,due::text from radar_tenders where deadline>current_date and checked>now()-interval '7 days' and (buyer ilike ${search} or title ilike ${search} or excerpt ilike ${search}) order by lower(buyer),published desc,notice desc) t order by deadline,id limit 13 offset ${offset}`,
        ),
      );
    if (route === "tracked")
      return json(
        publicTenders(
          await db`select notice id,buyer name,country,title,deadline::text,published::text,site website,excerpt,checked,analysis,note,due::text from radar_tenders where (note is not null or due is not null) and (buyer ilike ${search} or title ilike ${search}) order by due nulls last,notice limit 13 offset ${offset}`,
        ),
      );
    if (route === "prospects")
      return json(
        research(
          await db`select c.id,c.name,c.website,
(select json_build_object('body',left(e.body,1500),'url',e.url,'created',e.created) from opportunities latest join evidence e on e.opportunity=latest.id where latest.company=c.id and latest.listed=1 order by latest.id desc,e.id desc limit 1) publication,c.facts->>'description' description,c.facts->>'source' source,
c.facts->>'industry' industry,c.facts->>'country' country,signals.checked,signals.listings
from companies c cross join lateral (
select max(seen) checked,json_agg(snapshot) listings from (
 select title,url,seen,fit->'projects' projects,fit->'have' have,fit->'missing' missing,
 (select left(body,280) from evidence where opportunity=o.id order by id desc limit 1) excerpt
 from opportunities o join radar_fit f on f.opportunity=o.id and revision=(select revision from radar_control)
 where company=c.id and listed=1 and seen::timestamptz>now()-interval '7 days' and status<>'Archived'
 and category='job' and fit->>'decision' in ('Review','Candidate') and fit->>'confidence'='Documented'
 order by (fit->>'score')::int desc,seen desc,id desc limit 2
) snapshot) signals where signals.checked is not null and (name ilike ${search} or domain ilike ${search})
order by c.name,c.id limit 13 offset ${offset}`,
        ),
      );
    if (route === "companies")
      return json(
        research(
          await db`select c.id,c.name,c.website,
(select json_build_object('body',left(e.body,1500),'url',e.url,'created',e.created) from opportunities latest join evidence e on e.opportunity=latest.id where latest.company=c.id and latest.listed=1 order by latest.id desc,e.id desc limit 1) publication,c.checked,c.facts->>'country' country,c.facts->>'industry' industry,c.facts->>'description' description,c.facts->>'source' source,c.facts->>'collected' collected,
(select json_agg(x) from (select channel,url,status,checked from contacts where company=c.id order by (channel=url),id desc limit 4)x) channels
 ,(select json_agg(a) from (select title,url,seen from opportunities where company=c.id and listed=1 order by id desc limit 3)a) listings from companies c where name ilike ${search} or domain ilike ${search} order by c.name,id limit 13 offset ${offset}`,
        ),
      );
    if (route === "list") {
      const view = arg.get("view") || "all",
        state = arg.get("state") || "";
      return json(
        await db`with items as (select o.id,o.company,c.name,o.title,o.location,o.url,o.status,o.category,o.seen,o.listed,f.fit,f.analysis,
case when o.listed=0 or o.seen::timestamptz<now()-interval '7 days' or o.seen is null then 'Historical' else coalesce(f.fit->>'decision','Pending') end decision,
(select note from activities where opportunity=o.id order by id desc limit 1) note,
(select due from followups where opportunity=o.id and closed=0 order by due limit 1) due
from opportunities o join companies c on c.id=o.company left join radar_fit f on f.opportunity=o.id and f.revision=(select revision from radar_control)
where (o.title ilike ${search} or c.name ilike ${search}) and case ${view} when 'clients' then category='request' when 'freelance' then category='freelance' when 'jobs' then category='job' when 'contracts' then category='job' and fit->>'kind'='contract' when 'intel' then category in ('directory','funding','launch') when 'crm' then status<>'New' or exists(select from activities where opportunity=o.id) else true end),
ranked as(select *,row_number() over(partition by company order by (fit->>'score')::int desc nulls last,id desc) pos from items where case when ${state}::text<>'' then decision=${state} when ${view}='crm' then true else decision in ('Candidate','Review') and status<>'Archived' end)
select * from ranked order by case when ${view}='crm' then due end nulls last,pos,(fit->>'score')::int desc nulls last,id desc limit 13 offset ${offset}`,
      );
    }
    if (route === "reports")
      return json(
        await db`select id,period,created,data->>'leads' leads,case when json_typeof(data->'jobs')='number' then data->>'jobs' end jobs,coalesce(data->>'records',data->>'new') records from reports order by id desc limit 30`,
      );
  }
  if (req.method === "POST") {
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length") || Infinity) > 400000
    )
      return json(null, 413);
    const b = (await req.json()) as any;
    if (route === "details") {
      if (
        !b ||
        typeof b !== "object" ||
        !Array.isArray(b.work) ||
        b.work.length > 60 ||
        !Array.isArray(b.versions) ||
        b.versions.length > 8 ||
        b.versions.some(
          (v: any) =>
            !v || typeof v.text !== "string" || typeof v.skills !== "string",
        ) ||
        ["languages", "employment"].some(
          (k) => b[k] != null && typeof b[k] !== "string",
        ) ||
        b.versions.filter((v: any) => v.active).length > 1 ||
        b.work.some(
          (w: any) =>
            typeof w?.name !== "string" ||
            !w.name.trim() ||
            ["responsibilities", "evidence", "technologies", "industry"].some(
              (k) => w[k] != null && typeof w[k] !== "string",
            ),
        ) ||
        new Set(b.work.map((w: any) => w.name.trim().toLowerCase())).size !==
          b.work.length ||
        [...b.work, ...b.versions, b].some((obj) =>
          Object.entries(obj).some(
            ([k, v]) =>
              !["work", "versions", "sections"].includes(k) &&
              v != null &&
              !["string", "number", "boolean"].includes(typeof v),
          ),
        )
      )
        return json(null, 422);
      await db`with saved as(update profiles set details=${JSON.stringify(b)}::json where owner=1 and details::jsonb is distinct from ${JSON.stringify(b)}::jsonb returning owner),
changed as(update radar_control set revision=revision+1 where exists(select from saved) returning revision)
update radar_fit set revision=changed.revision,fit=fit||'{"have":[],"projects":[],"missing":[],"reasons":["Outside focus"]}'::jsonb from changed where fit->>'decision'='Rejected'`;
      ctx.waitUntil(rescore(db));
    } else if (route === "tender-note") {
      if (
        typeof b.note !== "string" ||
        b.note.length > 3000 ||
        typeof b.id !== "string" ||
        (b.due && !/^\d{4}-\d\d-\d\d$/.test(b.due))
      )
        return json(null, 422);
      const rows =
        await db`update radar_tenders set note=${b.note.trim() || null},due=${b.due || null} where notice=${b.id} returning notice`;
      if (!rows.length) return json(null, 404);
    } else if (route === "crm") {
      if (
        !Number.isInteger(b.id) ||
        ![
          "New",
          "Reviewing",
          "Shortlisted",
          "Contacted",
          "Replied",
          "Meeting Scheduled",
          "Negotiating",
          "Won",
          "Lost",
          "Archived",
        ].includes(b.status) ||
        typeof b.note !== "string" ||
        b.note.length > 3000 ||
        (b.due && !/^\d{4}-\d\d-\d\d$/.test(b.due))
      )
        return json(null, 422);
      const now = new Date().toISOString();
      await db`with changed as(update opportunities set status=${b.status} where id=${b.id} returning id),
log as(insert into activities(created,opportunity,status,note) select ${now},id,${b.status},${b.note} from changed),
closed as(update followups set closed=1 where opportunity=${b.id} and closed=0)
insert into followups(created,opportunity,due,closed) select ${now},id,${b.due || null},0 from changed where ${!!b.due}`;
    } else if (route === "batch") {
      return json({ processed: await rescore(db) });
    } else if (route === "run") {
      const queued = await enqueue(db, true);
      if (!queued.length) return json(null, 409);
      ctx.waitUntil(discover(db));
    } else if (
      route === "control" &&
      typeof b.enabled === "boolean" &&
      typeof b.ai === "boolean"
    ) {
      await db`update radar_control set enabled=${b.enabled},ai=${b.ai}`;
    } else if (
      route === "job" &&
      Number.isInteger(b.id) &&
      ["paused", "queued", "cancelled"].includes(b.state)
    ) {
      const rows =
        await db`update radar_queue set state=${b.state},attempt=case when state='failed' then 0 else attempt end where id=${b.id} and case ${b.state} when 'queued' then state in ('paused','failed') when 'paused' then state in ('running','queued') else state in ('running','queued','paused') end returning id`;
      if (!rows.length) return json(null, 409);
    } else if (route === "report") {
      await db`insert into reports(created,period,data) select ${new Date().toISOString()},'snapshot',json_build_object('records',count(*),'leads',count(*) filter(where category in ('request','freelance') and ok),'jobs',count(*) filter(where category='job' and ok)) from (select category,analysis->>'decision'='support' and listed=1 and seen::timestamptz>now()-interval '7 days' and status<>'Archived' ok from opportunities o left join radar_fit f on f.opportunity=o.id and revision=(select revision from radar_control)) x`;
    } else return json(null, 404);
    return json(true);
  }
  return json(null, 404);
}
export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(req.url);
    try {
      if (url.pathname === "/health")
        return json({ service: "ClientRadar V3" });
      if (url.pathname === "/ready") {
        if (
          !env.AUTH_URL ||
          !env.OWNER_ID ||
          !env.OWNER_EMAIL ||
          !env.DATABASE_URL
        )
          return json({ ready: false }, 503);
        const [check] = await connect(
          env,
        )`select singleton from radar_control where (select count(*) from users)=1 and exists(select from profiles where owner=1)`;
        if (!check) throw Error();
        return json({ ready: true });
      }
      if (
        req.method !== "GET" &&
        (req.headers.get("Origin") !== url.origin ||
          req.headers.get("X-Radar") !== "1")
      )
        return json(null, 403);
      if (req.method === "POST" && url.pathname.startsWith("/api/auth/")) {
        const action = url.pathname.slice(10);
        if (action !== "logout") {
          const mail = ["code", "recovery"].includes(action);
          const key = mail
            ? "owner-mail"
            : "login-" + req.headers.get("CF-Connecting-IP");
          if (!(await env.AUTH_LIMIT.limit({ key })).success)
            return json(null, 429);
        }
        return await auth(req, env, action);
      }
      if (!(await owner(req, env))) return json(null, 401);
      return await api(req, connect(env), env, ctx);
    } catch (e) {
      console.error("worker", e instanceof Error ? e.name : "unknown");
      return json(null, 503);
    }
  },
  async scheduled(event: ScheduledController, env: Env) {
    if (!env.DATABASE_URL) return;
    const db = connect(env);
    const [safe] =
      await db`update radar_control set heartbeat=now() where (select count(*) from users)=1 and exists(select from profiles where owner=1) returning singleton`;
    if (!safe) return;
    // Separate CPU budgets, within the same Neon wake window.
    switch (event.cron) {
      case "0 * * * *":
        await enqueue(db, false);
        await discover(db);
        break;
      case "1 * * * *":
        await rescore(db);
        break;
      case "2 * * * *":
        await qualify(db, env);
        break;
    }
  },
};
