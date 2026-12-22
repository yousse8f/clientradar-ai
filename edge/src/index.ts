import { matchingVersion } from "./match.ts";
import { account, track, preferencesFor } from "./account.ts";
import { careerDocuments } from "./documents.ts";
import { outreach } from "./outreach.ts";
import { companyDirectory } from "./company-discovery.ts";
import { sourceKinds } from "./ats.ts";
import { saveGmailDraft } from "./gmail-drafts.ts";
import { workspaceChat } from "./agents.ts";
import { resumeStudio } from "./resume.ts";
import { admin } from "./admin.ts";
import { connectGoogle, googleCallback } from "./google.ts";
import {
  settings,
  scoped,
  init,
  policy,
  googleReady,
  event,
  fail,
  type Actor,
} from "./platform.ts";
import { schedule, queue, work, scorePending } from "./scheduler.ts";
import { supportedScope } from "./tenders.ts";
import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { auth, principal, token } from "./auth.ts";
import { discover, enqueue, rescore } from "./jobs.ts";
export type Env = {
  APP_ORIGIN?: string;
  SUPPORT_EMAIL?: string;
  WORKER_VERSION?: { id: string; tag: string };
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  ADMIN_ORIGIN?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GMAIL_CLIENT_ID?: string;
  GMAIL_CLIENT_SECRET?: string;
  GMAIL_COMPOSE_APPROVED?: string;
  MAIL_KEY?: string;
  API_LIMIT?: RateLimit;
  MODEL?: string;
  AI_LIMIT?: number;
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
  actor?: Actor,
  rules: any = {},
) {
  const url = new URL(req.url),
    route = url.pathname.slice(5),
    arg = url.searchParams;
  if (!actor || actor.legacy) {
    const [guard] = await db`select count(*)::int n,min(id) first_id from users`;
    if (guard.n !== 1 || guard.first_id !== 1) return json(null, 403);
  }
  const tenant = !!actor && !actor.legacy;
  if (actor) {
    if (arg.has("tenant") || arg.has("owner") || arg.has("userId"))
      return fail(403, "scope");
    if (route === "account" || route.startsWith("account/"))
      return account(req, db, env, actor, rules, route.slice(8) || "account");
    if (route.startsWith("cv/")) {
      if (!rules.cv) return fail(403, "feature");
      const result = await careerDocuments(req, db, route, env, rules);
      if (result.ok && req.method==="POST" && route!=="cv/suggest" && rules.remote && rules.discovery)
        ctx.waitUntil(tenant ? scorePending(db) : rescore(db,32,false,undefined,true));
      return result;
    }
    if (route==="outreach/gmail-draft")
      return saveGmailDraft(req,db,env,actor,rules);
    if (route.startsWith("outreach/"))
      return rules.remote ? outreach(req, db, route.slice(9), env, rules) : fail(403, "feature");
    if (route === "discovery/companies")
      return rules.discovery && rules.startup ? companyDirectory(req, db) : fail(403, "feature");
    if (route === "assistant")
      return workspaceChat(req, db, env, rules);
    if (route === "support") {
      if(req.method==="GET") return json(await db`select id,kind,created from workspace.support_requests order by created desc limit 30`);
      if(req.method!=="POST" || !req.headers.get("content-type")?.startsWith("application/json")) return fail(405,"method");
      if(Number(req.headers.get("content-length")||Infinity)>9000) return fail(413,"body");
      const input=z.strictObject({kind:z.enum(["problem","feature"]),message:z.string().trim().min(10).max(2000)}).safeParse(await req.json().catch(()=>null));
      if(!input.success) return fail(422,"support");
      const [created]=await db`insert into workspace.support_requests(kind,message)
        select ${input.data.kind},${input.data.message} where (select count(*) from workspace.support_requests where created>now()-interval '1 day')<5
        returning id`;
      return created ? json(created,201) : fail(429,"quota");
    }
    if (route.startsWith("resumes/"))
      return rules.cv && rules.remote ? resumeStudio(req, db, route.slice(8),env,rules) : fail(403, "feature");
    const feature: Record<string, string> = {
      reports: "reports",
      report: "reports",
      batch: "discovery",
      run: "discovery",
      tenders: "freelance",
      tracked: "freelance",
      "tender-note": "freelance",
      prospects: "remote",
      companies: "remote",
      list:
        arg.get("view") === "intel"
          ? "startup"
          : arg.get("view") === "freelance" || arg.get("view") === "clients"
            ? "freelance"
            : "remote",
    };
    if (
      route === "list" &&
      arg.get("view") === "all" &&
      (!rules.remote || !rules.freelance || !rules.startup)
    )
      return fail(403, "feature");
    if (feature[route] && !rules[feature[route]]) return fail(403, "feature");
    if (route === "items") {
      const kinds = [
        "draft",
        "saved",
        "application",
        "contact",
        "notification",
        "sent",
        "reply",
      ];
      if (req.method === "GET") {
        const id = arg.get("id");
        if (id && !/^\d{1,9}$/.test(id)) return fail(400, "id");
        const rows =
          await db`select id,kind,body,created from workspace.items where (${id}::int is null or id=${id}::int) order by id desc limit 100`;
        return id && !rows.length ? fail(404, "item") : json(rows);
      }
      if (
        req.method === "POST" &&
        Number(req.headers.get("content-length") || Infinity) < 16000
      ) {
        const b = (await req.json()) as any;
        if (
          !kinds.includes(b.kind) ||
          typeof b.body !== "string" ||
          !b.body.trim() ||
          b.body.length > 5000 ||
          Object.keys(b).length !== 2
        )
          return fail(422, "item");
        return json(
          (
            await db`insert into workspace.items(kind,body) select ${b.kind},${b.body} where (select count(*) from workspace.items)<500 returning id`
          )[0] || null,
        );
      }
      return fail(400, "item");
    }
  }
  if (req.method === "GET") {
    if (route === "profile")
      return json(
        (await db`select details from profiles where owner=1`)[0].details || {},
      );
    if (route === "summary") {
      const [metrics] =
        await db`select (select count(distinct lower(buyer))::int from radar_tenders where deadline>current_date and checked>now()-interval '7 days') tenders,count(distinct company)::int companies,count(*)::int records,
count(*) filter(where fit->>'decision'='Rejected')::int rejected,
count(*) filter(where fit->>'decision'='Review')::int review,
count(*) filter(where fit->>'decision'='Candidate')::int candidate,
count(*) filter(where fit is null)::int pending,
count(*) filter(where fit->>'confidence'='Documented')::int documented,
count(*) filter(where fit->>'decision'='Candidate' and listed=1 and seen::timestamptz>now()-interval '7 days' and status<>'Archived' and category in ('request','freelance'))::int leads,
count(*) filter(where fit->>'decision'='Candidate' and listed=1 and seen::timestamptz>now()-interval '7 days' and status<>'Archived' and category='job')::int jobs
from opportunities o left join radar_fit f on f.opportunity=o.id and revision=(select revision from radar_control) and fit->>'version'=${String(matchingVersion)}`;
      const [system] = await db`select *,
(select count(*)::int from radar_queue where slot>now()-interval '24 hours') slots,
(select count(*)::int from radar_queue where slot>now()-interval '24 hours' and state='failed') failed,
(select round(100.0*sum((result->>'duplicates')::int)/nullif(sum((result->>'eligible')::int),0),1) from radar_queue where slot>now()-interval '24 hours' and result?'eligible') duplicate_percent,
(select count(*) from radar_usage where started>now()-interval '24 hours')::int calls,(select count(*) from radar_usage where status='error' and started>now()-interval '24 hours')::int errors,(select sum(tokens) from radar_usage where started>now()-interval '24 hours') tokens,
(select failure from radar_usage order by id desc limit 1) failure,(select remaining from radar_usage order by id desc limit 1) remaining from radar_control`;
      const queue =
        await db`select q.*,coalesce(s.board,${tenant ? "Profile matching" : "EU Â· TED"}::text) board from radar_queue q left join sources s on s.id=q.source order by q.id desc limit 20`;
      const sources =
        await db`select s.board,s.kind,s.checked,h.next_at,h.last_failure,h.consecutive_failures,h.successes,h.failures
          from sources s left join public.source_health h on h.key='board:'||s.id::text
          where s.enabled=1 and s.kind=any(${[...sourceKinds]}::text[]) order by s.checked nulls first limit 100`;
      const [intelligence] = actor ? await db`select now() observed,
        (select count(distinct entity)::int from public.company_discovery where first_seen>now()-interval '7 days') registry_recent,
        (select count(*)::int from public.verified_employers where checked>now()-interval '30 days') verified_employers,
        (select count(*)::int from opportunities where listed=1 and seen::timestamptz>now()-interval '7 days') active,
        (select count(distinct lower(address))::int from (
          select address from public.company_channels where checked>now()-interval '30 days'
          union all select address from public.job_channels where checked>now()-interval '7 days'
        ) contacts) published_contacts,
        (select count(*)::int from public.company_channels where status='mailbox_verified' and checked>now()-interval '30 days') verified_mailboxes,
        (select count(*)::int from workspace.resume_versions) resumes,
        (select count(*)::int from workspace.outreach_drafts) outreach_drafts,
        (select count(*)::int from workspace.outreach_drafts where self_reported_sent is not null) reported_sent,
        (select count(*)::int from radar_usage where status='ok' and started>now()-interval '24 hours') ai_success,
        (select reserved from public.radar_ai_budget where day=(now() at time zone 'UTC')::date) reserved,
        (select updated from public.source_health order by updated desc limit 1) discovery_updated` : [];
      const [personal] = actor
        ? await db`select details->>'fullName' as name,details->>'title' title,details->>'onboarded' as onboarded,jsonb_array_length(coalesce(details::jsonb->'versions','[]')) cvs,jsonb_array_length(coalesce(details::jsonb->'work','[]')) projects,
 (select count(*)::int from public.radar_events where actor=${actor.id} and kind='security' and created>now()-interval '24 hours') security_count,
 (select count(*)::int from workspace.items where kind='draft') drafts,
 (select count(*)::int from workspace.items where kind='sent') sent,
 (select count(*)::int from workspace.items where kind='reply') received,
 (select count(*)::int from followups where closed=0 and due::date<=current_date) due,
 (select count(*)::int from workspace.items where kind='saved') saved,
 (select count(*)::int from workspace.items where kind='application') applications,
 (select count(*)::int from opportunities where status='Replied') replies,
 (select count(*)::int from opportunities where category='launch') startups,
 (select count(*)::int from followups where closed=0 and due::date>=current_date) upcoming,
 exists(select from workspace.mailboxes where provider='gmail') gmail from profiles where owner=1`
        : [];
      return json({
        ...(actor ? await preferencesFor(db) : {}),
        personal,
        linked: !!actor?.google,
        googleOnly: actor?.subject.startsWith("google:"),
        tenant: !!tenant,
        features: actor
          ? {
              ...rules,
              google: rules.google && googleReady(env),
              integrations: rules.integrations && googleReady(env, true),
            }
          : undefined,
        metrics,
        intelligence,
        system,
        queue,
        sources,
        catalog: {
          employers: metrics.companies,
          feeds: sources.length,
          qualified: metrics.jobs,
        },
        email: actor?.email || env.OWNER_EMAIL,
        supportEmail: z.email().max(254).safeParse(rules.supportEmail ?? env.SUPPORT_EMAIL).data ?? null,
        provider:
          rules.provider === "groq" && env.GROQ_KEY ? "Groq" : "Workers AI",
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
 from opportunities o join radar_fit f on f.opportunity=o.id and revision=(select revision from radar_control) and fit->>'version'=${String(matchingVersion)}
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
      const prefs = actor ? (await preferencesFor(db)).preferences : {};
      return json(
        await db`with items as (select o.id,o.company,c.name,o.title,o.location,o.url,o.status,o.category,o.seen,o.listed,f.fit,f.analysis,
coalesce(
 (select jsonb_build_object('address',address,'role',role,'source',source,'checked',checked,'status',status,'evidence',evidence) from public.job_channels where opportunity=o.id and checked>now()-interval '7 days'),
 (select jsonb_build_object('address',address,'role',role,'source',source,'checked',checked,'status',status,'evidence',evidence,'name',contact_name) from public.company_channels where company=o.company and checked>now()-interval '30 days' order by checked desc,address limit 1)
) contact,
(select count(*) from unnest(string_to_array(${[prefs.countries, prefs.industries, prefs.specialization].filter(Boolean).join(",")},',')) as term where trim(term)<>'' and strpos(lower(concat_ws(' ',o.location,o.title,c.facts->>'country',c.facts->>'industry')),lower(trim(term)))>0) as preference_matches,
case when o.listed=0 or o.seen::timestamptz<now()-interval '7 days' or o.seen is null then 'Historical' else coalesce(f.fit->>'decision','Pending') end decision,
(select note from activities where opportunity=o.id order by id desc limit 1) note,
(select due from followups where opportunity=o.id and closed=0 order by due limit 1) due
from opportunities o join companies c on c.id=o.company left join radar_fit f on f.opportunity=o.id and f.revision=(select revision from radar_control) and fit->>'version'=${String(matchingVersion)}
where (${view}='crm' or (coalesce((fit->>'score')::int,0)>=${prefs.minimum || 0} and case ${prefs.category || "all"} when 'job' then category='job' when 'contract' then fit->>'kind'='contract' when 'freelance' then category='freelance' when 'startup' then category in ('launch','funding','directory') else true end)) and case when category='job' then ${rules.remote !== false}::boolean when category in ('request','freelance') then ${rules.freelance !== false}::boolean else ${rules.startup !== false}::boolean end and (o.title ilike ${search} or c.name ilike ${search}) and case ${view} when 'clients' then category='request' when 'freelance' then category='freelance' when 'jobs' then category='job' when 'contracts' then category='job' and fit->>'kind'='contract' when 'intel' then category in ('directory','funding','launch') when 'crm' then status<>'New' or exists(select from activities where opportunity=o.id) else true end),
ranked as(select *,row_number() over(partition by company order by (fit->>'score')::int desc nulls last,id desc) pos from items where case when ${state}::text<>'' then decision=${state} when ${view}='crm' then true else decision in ('Candidate','Review','Pending') and status<>'Archived' end)
select * from ranked order by case when ${view}='crm' then due end nulls last,pos,preference_matches desc,(fit->>'score')::int desc nulls last,id desc limit 13 offset ${offset}`,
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
    if (
      !b ||
      typeof b !== "object" ||
      [
        "role",
        "owner",
        "tenant",
        "userId",
        "overrides",
        "permissions",
        "quota",
      ].some((k) => k in b)
    )
      return fail(403, "scope");
    if (route === "details") {
      if (actor && (!rules.cv || !rules.portfolio)) {
        const [old] = await db`select details from profiles where owner=1`;
        if (
          (!rules.cv &&
            JSON.stringify(old.details?.versions || []) !==
              JSON.stringify(b.versions)) ||
          (!rules.portfolio &&
            JSON.stringify(old.details?.work || []) !== JSON.stringify(b.work))
        )
          return fail(403, "feature");
      }
      if (
        !b ||
        typeof b !== "object" ||
        !Array.isArray(b.work) ||
        b.work.length > 60 ||
        !Array.isArray(b.versions) ||
        b.versions.length > 8 ||
        b.versions.some(
          (v: any) =>
            !v ||
            typeof v.text !== "string" ||
            typeof v.skills !== "string" ||
            (v.active != null && typeof v.active !== "boolean") ||
            (v.sections != null &&
              (typeof v.sections !== "object" ||
                Array.isArray(v.sections) ||
                Object.values(v.sections).some((x) => typeof x !== "string"))),
        ) ||
        ["languages", "employment"].some(
          (k) => b[k] != null && typeof b[k] !== "string",
        ) ||
        b.versions.filter((v: any) => v.active).length > 1 ||
        b.work.some(
          (w: any) =>
            typeof w?.name !== "string" ||
            !w.name.trim() ||
            (w.thumbnail != null &&
              (typeof w.thumbnail !== "string" ||
                w.thumbnail.length > 90000 ||
                !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(
                  w.thumbnail,
                ))) ||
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
select revision from changed`;
      if (!actor || (rules.discovery && rules.remote)) {
        ctx.waitUntil(tenant ? scorePending(db) : rescore(db, 32,false,undefined,!!actor));
      }
    } else if (route === "tender-note") {
      if (
        typeof b.note !== "string" ||
        b.note.length > 3000 ||
        typeof b.id !== "string" ||
        (b.due && !/^\d{4}-\d\d-\d\d$/.test(b.due))
      )
        return json(null, 422);
      const rows = tenant
        ? await db`insert into workspace.annotations(notice,note,due) select notice,${b.note.trim() || null},${b.due || null} from radar_tenders where notice=${b.id} on conflict(tenant,notice) do update set note=excluded.note,due=excluded.due returning notice`
        : await db`update radar_tenders set note=${b.note.trim() || null},due=${b.due || null} where notice=${b.id} returning notice`;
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
      if (tenant) {
        const rows =
          await db`with changed as(insert into activities(opportunity,status,note,created) select id,${b.status},${b.note},now() from opportunities where id=${b.id} returning opportunity),
 closed as(update followups set closed=1 where opportunity in(select opportunity from changed) and closed=0),
 added as(insert into followups(created,opportunity,due,closed) select now(),opportunity,${b.due || null},0 from changed where ${!!b.due}) select * from changed`;
        if (!rows.length) return fail(404, "opportunity");
      } else
        await db`with changed as(update opportunities set status=${b.status} where id=${b.id} returning id),
log as(insert into activities(created,opportunity,status,note) select ${now},id,${b.status},${b.note} from changed),
closed as(update followups set closed=1 where opportunity=${b.id} and closed=0)
insert into followups(created,opportunity,due,closed) select ${now},id,${b.due || null},0 from changed where ${!!b.due}`;
    } else if (route === "batch") {
      if (actor && !rules.remote && route === "batch")
        return fail(403, "disabled");
      if (tenant) {
        if (!(await queue(db, rules))) return fail(429, "quota");
        return json({ processed: await work(db) });
      }
      return json({ processed: await rescore(db,32,false,undefined,!!actor) });
    } else if (route === "run") {
      if (tenant) {
        if (!(await queue(db, rules))) return fail(429, "quota");
        ctx.waitUntil(work(db));
        return json(true);
      }
      const queued = await enqueue(db, true, rules);
      if (!queued.length) return json(null, 409);
      ctx.waitUntil(discover(db, rules));
    } else if (
      route === "control" &&
      typeof b.enabled === "boolean" &&
      typeof b.ai === "boolean"
    ) {
      if (
        actor &&
        ((b.enabled && !rules.scheduled) || (b.ai && !rules.discovery))
      )
        return fail(403, "feature");
      await db`update radar_control set enabled=${b.enabled},ai=${b.ai}`;
    } else if (
      route === "job" &&
      Number.isInteger(b.id) &&
      ["paused", "queued", "cancelled"].includes(b.state)
    ) {
      const rows =
        await db`update radar_queue set state=${b.state},attempt=case when state in ('failed','paused') then 0 else attempt end,lease=null where id=${b.id} and case ${b.state} when 'queued' then state in ('paused','failed') when 'paused' then state in ('running','queued') else state in ('running','queued','paused') end returning id`;
      if (!rows.length) return json(null, 409);
    } else if (route === "report") {
      await db`insert into reports(created,period,data) select ${new Date().toISOString()},'snapshot',json_build_object('records',count(*),'leads',count(*) filter(where category in ('request','freelance') and ok),'jobs',count(*) filter(where category='job' and ok)) from (select category,fit->>'decision'='Candidate' and listed=1 and seen::timestamptz>now()-interval '7 days' and status<>'Archived' ok from opportunities o left join radar_fit f on f.opportunity=o.id and revision=(select revision from radar_control) and fit->>'version'=${String(matchingVersion)}) x`;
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
        return json({ service: "ClientRadar V3", version: env.WORKER_VERSION?.id, release: env.WORKER_VERSION?.tag });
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
        )`select true as ready where (select count(*) from radar_score_due)>=0`;
        if (!check) throw Error();
        return json({ ready: true });
      }
      const origin = req.headers.get("Origin");
      const isAdmin = url.pathname.startsWith("/api/v1/admin/");
      const cors =
        isAdmin &&
        env.ADMIN_ORIGIN &&
        origin === env.ADMIN_ORIGIN &&
        origin.startsWith("https://");
      if (origin && origin !== url.origin && !cors) return fail(403, "origin");
      if (cors && req.method === "OPTIONS")
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": origin!,
            "Access-Control-Allow-Credentials": "true",
            "Access-Control-Allow-Headers": "Content-Type, X-Radar",
            "Access-Control-Allow-Methods": "GET, PATCH",
            Vary: "Origin",
          },
        });
      if (
        req.method !== "GET" &&
        (!origin || req.headers.get("X-Radar") !== "1")
      )
        return fail(403, "csrf");
      const handle = async () => {
        const action = url.pathname.startsWith("/api/auth/")
          ? url.pathname.slice(10)
          : "";

        const key = req.headers.get("CF-Connecting-IP") || "local";
        if (env.API_LIMIT && !(await env.API_LIMIT.limit({ key })).success)
          return fail(429, "rate");
        if (
          action &&
          action !== "options" &&
          action !== "logout" &&
          !(await env.AUTH_LIMIT.limit({ key })).success
        )
          return fail(429, "rate");
        if (!token(req) && !action) return fail(401, "login_required");
        const db = connect(env);
        const config = await settings(db);
        if (action === "options" && req.method === "GET")
          return json({
            google: config.google && googleReady(env),
            registration: config.registration,
            maintenance: config.maintenance,
          });
        if (action === "callback" && req.method === "GET") {
          return googleCallback(req, db, env, config, (id) => scoped(db, id));
        }
        if (
          action &&
          req.method === "POST" &&
          ![
            "link",
            "unlink",
            "gmail",
            "disconnect",
            "github",
            "github-disconnect",
          ].includes(action)
        ) {
          if (action === "google")
            return connectGoogle(req, db, env, null, config, action);
          return auth(req, env, action, db, config.registration);
        }
        const actor = await principal(req, db, env, config.registration);
        if (!actor) return fail(401, "login_required");

        const rules = policy(config, actor);
        const local = scoped(db, actor.id, actor.legacy);
        if (!(await track(req, local, actor))) return fail(401, "revoked");
        if (isAdmin) return admin(req, db, env, actor);
        if (
          action &&
          req.method === "POST" &&
          [
            "link",
            "unlink",
            "gmail",
            "disconnect",
            "github",
            "github-disconnect",
          ].includes(action)
        )
          return connectGoogle(req, local, env, actor, rules, action);
        if (config.maintenance) return fail(503, "maintenance");
        if (!actor.legacy) await init(local);
        return api(req, local, env, ctx, actor, rules);
      };
      const response = await handle();
      if (cors) {
        response.headers.set("Access-Control-Allow-Origin", origin!);
        response.headers.set("Access-Control-Allow-Credentials", "true");
        response.headers.set("Vary", "Origin");
      }
      return response;
    } catch (e) {
      if (e instanceof SyntaxError) return fail(400, "json");
      console.error("worker", e instanceof Error ? e.name : "unknown");
      if (env.DATABASE_URL)
        ctx.waitUntil(
          event(connect(env), null, "worker.failed", "errors").catch(() => {}),
        );
      return fail(503, "service");
    }
  },
  async scheduled(event: ScheduledController, env: Env) {
    if (env.DATABASE_URL) await schedule(connect(env), env, event.cron);
  },
};
