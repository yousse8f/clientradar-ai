import { z } from "zod";
import type { DB, Env } from "./index.ts";
import { aiTask } from "./agents.ts";
import { skills } from "./match.ts";
import { fail, reply } from "./platform.ts";

const requestBody = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    claims: z.array(z.uuid()).min(1).max(40),
  }),
  z.strictObject({ action: z.literal("approve"), id: z.uuid() }),
  z.strictObject({ action: z.literal("suggest"), consent: z.literal(true) }),
]);
const analyze = (body: string, facts: { evidence: string }[]) => {
  const required = skills(
    body
      .split(/[\n;]|\.\s/)
      .filter(
        (line) =>
          /\b(required|must|minimum|mandatory|essential)\b/i.test(line) &&
          !/\b(preferred|optional|nice to have)\b/i.test(line),
      )
      .join(" "),
  );
  const evidenced = skills(facts.map((fact) => fact.evidence).join(" "));
  const missing = required.filter((term) => !evidenced.includes(term));
  return {
    known: required.length > 0,
    required,
    missing,
    covered: required.filter((term) => !missing.includes(term)),
  };
};

export async function resumeStudio(
  req: Request,
  db: DB,
  path: string,
  env: Env,
  rules: { aiLimit: number },
) {
  if (!/^\d{1,9}$/.test(path)) return fail(404, "opportunity");
  const opportunity = Number(path);
  const [job] =
    await db`select o.title,o.url,(select left(e.body,8000) from evidence e where e.opportunity=o.id order by e.id desc limit 1) requirements
    from opportunities o where o.id=${opportunity}`;
  if (!job) return fail(404, "opportunity");
  if (req.method === "GET") {
    const versions =
      await db`select r.id,r.title,r.facts,r.assessment,r.created,r.approved,
      not exists(select 1 from jsonb_array_elements(r.facts) f where not exists(
        select 1 from workspace.cv_claims c where c.id=(f->>'id')::uuid
      )) current from workspace.resume_versions r where r.opportunity=${opportunity} order by created desc limit 30`;
    return reply({ job, versions });
  }
  if (
    req.method !== "POST" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return fail(405, "method");
  if (Number(req.headers.get("content-length") || Infinity) > 10000)
    return fail(413, "body");
  const parsed = requestBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(422, "resume");
  const action = parsed.data;
  if (action.action === "suggest") {
    const confirmed =
      await db`select c.id,c.kind,left(substr(d.document,c.start_at,c.span_length),240) evidence
      from workspace.cv_claims c join workspace.cv_revisions d on d.tenant=c.tenant and d.id=c.revision
      where c.kind in ('skill','employment','freelance','project','responsibility','achievement','education','certification','language')
      and (d.id=(select id from workspace.cv_revisions order by created desc,id desc limit 1))
      order by c.start_at limit 30`;
    if (!confirmed.length || !job.requirements)
      return fail(422, "missing_evidence");
    const suggestions = await aiTask(
      db,
      env,
      rules,
      "resume_selection",
      "Choose the indices of exact confirmed evidence for this job, in resume order. Include relevant employment history, dates as supplied, and project evidence. Omit irrelevant facts. Do not write, edit or invent facts.",
      {
        job: job.title,
        requirements: job.requirements.slice(0, 3000),
        facts: confirmed.map((fact, index) => ({
          index,
          kind: fact.kind,
          evidence: fact.evidence.replace(/\S+@\S+/g, "[redacted]"),
        })),
      },
      z.strictObject({
        indices: z
          .array(
            z
              .int()
              .min(0)
              .max(confirmed.length - 1),
          )
          .max(18),
      }),
    );
    return suggestions.ok
      ? reply({
          claims: [...new Set(suggestions.data.indices)].map(
            (index) => confirmed[index].id,
          ),
        })
      : fail(suggestions.reason === "quota" ? 429 : 503, suggestions.reason);
  }
  if (action.action === "approve") {
    const [approved] =
      await db`update workspace.resume_versions r set approved=coalesce(approved,now())
      where r.opportunity=${opportunity} and r.id=${action.id}
      and not exists(select 1 from jsonb_array_elements(r.facts) f
        where not exists(select 1 from workspace.cv_claims c where c.id=(f->>'id')::uuid))
      returning id,approved`;
    return approved ? reply(approved) : fail(409, "stale_claims");
  }
  const ids = [...new Set(action.claims)];
  const facts = await db`select c.id,c.kind,c.revision,c.start_at,c.span_length,
    substr(d.document,c.start_at,c.span_length) evidence from workspace.cv_claims c
    join workspace.cv_revisions d on d.tenant=c.tenant and d.id=c.revision
    join jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) with ordinality as ordered(id,position)
    on c.id=ordered.id::uuid order by ordered.position`;
  if (facts.length !== ids.length) return fail(422, "unconfirmed_claims");
  const assessment = analyze(
    job.requirements || "",
    facts as { evidence: string }[],
  );
  const [created] =
    await db`insert into workspace.resume_versions(opportunity,title,facts,assessment)
    select ${opportunity},${job.title},${JSON.stringify(facts)}::jsonb,${JSON.stringify(assessment)}::jsonb
    where (select count(*) from workspace.resume_versions where opportunity=${opportunity})<30 returning id`;
  return created ? reply(created, 201) : fail(409, "version_limit");
}
