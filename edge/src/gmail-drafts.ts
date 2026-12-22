import { z } from "zod";
import type { DB, Env } from "./index.ts";
import { fail, reply, type Actor } from "./platform.ts";
import { gmailDraftToken } from "./google.ts";
import { sourceJson, SourceError } from "./network.ts";
import { draftMime, resumeAttachment } from "./mime.ts";
import { matchingVersion } from "./match.ts";

const input = z.strictObject({
  opportunity: z.int().positive(),
  revision: z.int().positive(),
  resume: z.uuid(),
  recipient: z.email().max(254),
  approved: z.literal(true),
});

export async function saveGmailDraft(
  req: Request,
  db: DB,
  env: Env,
  actor: Actor,
  rules: any,
) {
  if (req.method !== "POST") return fail(405, "method");
  if (
    env.GMAIL_COMPOSE_APPROVED !== "true" ||
    !rules.integrations ||
    !rules.remote ||
    !rules.cv
  )
    return fail(403, "gmail_draft_disabled");
  if (!actor.fresh) return fail(403, "fresh_required");
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length") || Infinity) > 4000
  )
    return fail(413, "body");
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(422, "approval");
  const { opportunity, revision, resume, recipient } = parsed.data;
  const [draft] =
    await db`select d.subject,d.body,r.facts from workspace.outreach_drafts d
    join workspace.resume_versions r on r.tenant=d.tenant and r.opportunity=d.opportunity
    join opportunities o on o.id=d.opportunity
    join radar_fit f on f.opportunity=o.id cross join radar_control c
    where d.opportunity=${opportunity} and d.revision=${revision} and r.id=${resume} and r.approved is not null
    and o.listed=1 and o.seen::timestamptz>now()-interval '7 days' and f.revision=c.revision
    and f.fit->>'eligibility'='pass' and f.fit->>'version'=${String(matchingVersion)}
    and not exists(select 1 from evidence e where e.opportunity=o.id and e.created::timestamptz>f.checked)
    and not exists(select 1 from jsonb_array_elements(r.facts) fact
       where not exists(select 1 from workspace.cv_claims c where c.id=(fact->>'id')::uuid))
    and (exists(select 1 from public.job_channels where opportunity=o.id and address=${recipient} and checked>now()-interval '7 days')
         or exists(select 1 from public.company_channels where company=o.company and address=${recipient} and checked>now()-interval '30 days'))`;
  if (!draft) return fail(409, "review_required");
  const raw = draftMime(
    recipient,
    draft.subject,
    draft.body,
    resumeAttachment(
      draft.facts.map((fact: { evidence: string }) => fact.evidence),
    ),
    crypto.randomUUID(),
  );
  const access = await gmailDraftToken(env, db, actor).catch(() => null);
  if (!access) return fail(403, "gmail_compose_consent");
  const [reservation] =
    await db`insert into workspace.gmail_draft_ops(opportunity,revision,resume,recipient)
    select ${opportunity},${revision},${resume},${recipient}
    where (select count(*) from workspace.gmail_draft_ops where created>now()-interval '1 day')<5
    on conflict do nothing returning state`;
  if (!reservation) {
    const [old] =
      await db`select provider_id,state from workspace.gmail_draft_ops where opportunity=${opportunity}
      and revision=${revision} and resume=${resume} and recipient=${recipient}`;
    return old?.provider_id
      ? reply({ id: old.provider_id, reused: true })
      : fail(409, "draft_pending_or_daily_limit");
  }
  try {
    const result = z.object({ id: z.string().min(1).max(200) }).parse(
      await sourceJson(
        "https://gmail.googleapis.com/gmail/v1/users/me/drafts",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + access,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ message: { raw } }),
        },
        32000,
      ),
    );
    await db`update workspace.gmail_draft_ops set provider_id=${result.id},state='created'
      where opportunity=${opportunity} and revision=${revision} and resume=${resume} and recipient=${recipient}`;
    return reply({ id: result.id, reused: false }, 201);
  } catch (error) {
    const refused =
      error instanceof SourceError &&
      error.status >= 400 &&
      error.status < 500 &&
      error.status !== 429;
    await db`update workspace.gmail_draft_ops set state=${refused ? "rejected" : "unknown"}
      where opportunity=${opportunity} and revision=${revision} and resume=${resume} and recipient=${recipient}`;
    return fail(502, refused ? "gmail_rejected" : "gmail_check_drafts");
  }
}
