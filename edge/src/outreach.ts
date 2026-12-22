import { z } from "zod";
import type { DB, Env } from "./index.ts";
import { aiTask } from "./agents.ts";
import { matchingVersion } from "./match.ts";
import { fail, reply } from "./platform.ts";

const input = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("suggest"),
    language: z.enum(["en", "ar"]),
    consent: z.literal(true),
  }),
  z.strictObject({
    action: z.literal("save"),
    revision: z.int().nonnegative(),
    subject: z.string().trim().min(1).max(300),
    body: z.string().trim().min(1).max(5000),
  }),
  z.strictObject({
    action: z.enum(["opened", "self_reported_sent"]),
    revision: z.int().positive(),
  }),
]);

export async function outreach(
  request: Request,
  db: DB,
  path: string,
  env: Env,
  rules: any,
) {
  if (path === "workspace" && request.method === "GET")
    return reply(
      await db`select d.opportunity,d.subject,d.updated,d.opened,d.self_reported_sent,o.title,o.url,c.name
      from workspace.outreach_drafts d join opportunities o on o.id=d.opportunity join companies c on c.id=o.company
      order by d.updated desc limit 100`,
    );
  const id = Number(path);
  if (!/^\d{1,9}$/.test(path) || id < 1) return fail(404, "opportunity");
  const [listing] =
    await db`select o.id,o.url,o.title,c.name from opportunities o join companies c on c.id=o.company where o.id=${id} and o.listed=1`;
  if (!listing) return fail(404, "opportunity");
  if (request.method === "GET") {
    const [draft] =
      await db`select subject,body,revision,opened,self_reported_sent,updated,
      (select r.id from workspace.resume_versions r where r.opportunity=${id} and r.approved is not null
       and not exists(select 1 from jsonb_array_elements(r.facts) f
         where not exists(select 1 from workspace.cv_claims c where c.id=(f->>'id')::uuid))
       order by r.approved desc limit 1) as "approvedResume",
      (${env.GMAIL_COMPOSE_APPROVED==="true" && rules.integrations && rules.cv} and
        exists(select 1 from workspace.mailboxes where provider='gmail' and capability='compose')) as "gmailReady"
      from workspace.outreach_drafts where opportunity=${id}`;
    return reply(draft ?? null);
  }
  if (
    request.method !== "POST" ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return fail(404, "route");
  if (Number(request.headers.get("content-length") || Infinity) > 20000)
    return fail(413, "body");
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(422, "draft");
  const action = parsed.data;
  if (action.action === "save" || action.action === "suggest") {
    const [fit] =
      await db`select f.fit from radar_fit f cross join radar_control c
      where f.opportunity=${id} and f.revision=c.revision and f.fit->>'eligibility'='pass'
      and f.fit->>'version'=${String(matchingVersion)}
      and not exists(select 1 from evidence e where e.opportunity=f.opportunity and e.created::timestamptz>f.checked)`;
    if (!fit) return fail(409, "eligibility");
    if (action.action === "suggest") {
      if (!rules.cv) return fail(403, "feature");
      const [approved] =
        await db`select facts from workspace.resume_versions r where opportunity=${id} and approved is not null
        and not exists(select 1 from jsonb_array_elements(r.facts) f where not exists(select 1 from workspace.cv_claims c where c.id=(f->>'id')::uuid))
        order by approved desc limit 1`;
      if (!approved) return fail(409, "approve_resume");
      const facts = approved.facts
        .slice(0, 6)
        .map((fact: { evidence: string }) =>
          fact.evidence
            .slice(0, 250)
            .replace(/\S+@\S+|https?:\/\/\S+/g, "[redacted]"),
        );
      const result = await aiTask(
        db,
        env,
        rules,
        "outreach",
        "Write a brief professional email subject and body for a human to review. Refer directly to the role and at most two provided facts. Do not invent metrics, dates, recipient identity or experience. Use the selected language.",
        {
          language: action.language,
          role: listing.title,
          company: listing.name,
          facts,
          skills: fit.fit.have,
        },
        z.strictObject({
          subject: z.string().trim().min(1).max(300),
          body: z.string().trim().min(1).max(1600),
        }),
      );
      return result.ok
        ? reply(result.data)
        : fail(result.reason === "quota" ? 429 : 503, result.reason);
    }
    const [saved] =
      action.revision === 0
        ? await db`insert into workspace.outreach_drafts(opportunity,subject,body)
          select ${id},${action.subject},${action.body} where (select count(*) from workspace.outreach_drafts)<250
          on conflict(tenant,opportunity) do nothing returning revision`
        : await db`update workspace.outreach_drafts set subject=${action.subject},body=${action.body},revision=revision+1,
          updated=now(),opened=null,self_reported_sent=null
          where opportunity=${id} and revision=${action.revision} returning revision`;
    return saved ? reply(saved) : fail(409, "draft_revision");
  }
  const [updated] = await db`update workspace.outreach_drafts set
    opened=case when ${action.action === "opened"} then coalesce(opened,now()) else opened end,
    self_reported_sent=case when ${action.action === "self_reported_sent"} then coalesce(self_reported_sent,now()) else self_reported_sent end
    where opportunity=${id} and revision=${action.revision} returning opened,self_reported_sent`;
  return updated ? reply(updated) : fail(409, "draft_revision");
}
