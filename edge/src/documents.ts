import { z } from "zod";
import type { DB, Env } from "./index.ts";
import { aiTask } from "./agents.ts";
import { fail, reply } from "./platform.ts";

const selection = z.strictObject({
  revision: z.uuid(),
  start: z.int().min(1).max(24000),
  length: z.int().min(1).max(1000),
  kind: z.enum([
    "employment",
    "education",
    "certification",
    "project",
    "skill",
    "freelance",
    "responsibility",
    "achievement",
    "language",
    "eligibility",
    "preference",
  ]),
});
const document = z.strictObject({
  filename: z.string().trim().min(1).max(255),
  text: z
    .string()
    .min(1)
    .max(24000)
    .refine((value) => value.trim().length > 0),
});

export async function careerDocuments(
  request: Request,
  db: DB,
  route: string,
  env: Env,
  rules: { aiLimit: number },
) {
  if (request.method === "GET" && route === "cv/revisions")
    return reply(
      await db`select id,filename,document,created from workspace.cv_revisions order by created desc limit 16`,
    );
  if (request.method === "GET" && route === "cv/claims")
    return reply(
      await db`select c.id,c.revision,c.kind,c.start_at,c.span_length,c.confirmed,
      substring(d.document from c.start_at for c.span_length) evidence
      from workspace.cv_claims c join workspace.cv_revisions d on d.tenant=c.tenant and d.id=c.revision
      order by c.confirmed desc limit 200`,
    );
  if (
    request.method !== "POST" ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return fail(404, "route");
  if (Number(request.headers.get("content-length") || Infinity) > 110000)
    return fail(413, "body");
  const body = await request.json().catch(() => null);
  if (route === "cv/suggest") {
    const parsed = z
      .strictObject({ revision: z.uuid(), consent: z.literal(true) })
      .safeParse(body);
    if (!parsed.success) return fail(422, "revision");
    const [record] =
      await db`select document from workspace.cv_revisions where id=${parsed.data.revision}`;
    if (!record) return fail(404, "revision");
    let offset = 1;
    const lines: { start: number; length: number; text: string }[] = [];
    for (const text of String(record.document).split("\n")) {
      const length = Array.from(text).length;
      if (
        length &&
        length <= 240 &&
        text.trim() &&
        !/@|https?:\/\/|\+?\d[\d ()-]{7,}/i.test(text)
      )
        lines.push({ start: offset, length, text });
      offset += length + 1;
      if (lines.length === 40) break;
    }
    if (!lines.length) return fail(422, "no_evidence");
    const schema = z.strictObject({
      suggestions: z
        .array(
          z.strictObject({
            index: z
              .int()
              .min(0)
              .max(lines.length - 1),
            kind: selection.shape.kind,
          }),
        )
        .max(12),
    });
    const result = await aiTask(
      db,
      env,
      rules,
      "cv_analysis",
      "Classify specific professional evidence into the claim categories. Return an index for each complete piece of evidence. Omit contact details, ambiguous text, headings alone and duplicate lines. Do not infer facts.",
      lines.map((line, index) => ({ index, text: line.text })),
      schema,
    );
    if (!result.ok)
      return fail(result.reason === "quota" ? 429 : 503, result.reason);
    return reply(
      result.data.suggestions.map(({ index, kind }) => ({
        ...lines[index],
        kind,
      })),
    );
  }
  if (route === "cv/revisions") {
    const parsed = document.safeParse(body);
    if (!parsed.success) return fail(422, "document");
    const { filename, text } = parsed.data;
    const [row] =
      await db`with added as (insert into workspace.cv_revisions(digest,filename,document)
      select sha256(convert_to(${text},'UTF8')),${filename},${text}
      where (select count(*) from workspace.cv_revisions)<16
      on conflict(tenant,digest) do nothing returning id),
      invalidate as (update workspace.radar_control set revision=revision+1 where exists(select 1 from added))
      select id from added`;
    if (row) return reply(row, 201);
    const [existing] =
      await db`select id from workspace.cv_revisions where digest=sha256(convert_to(${text},'UTF8'))`;
    return existing ? reply(existing) : fail(409, "document_limit");
  }
  if (route === "cv/claims") {
    const parsed = selection.safeParse(body);
    if (!parsed.success) return fail(422, "claim");
    const { revision, start, length, kind } = parsed.data;
    const [row] =
      await db`with added as (insert into workspace.cv_claims(revision,start_at,span_length,kind)
      select id,${start},${length},${kind} from workspace.cv_revisions where id=${revision}
      and ${start}::int+${length}::int-1<=char_length(document)
      and btrim(substr(document,${start}::int,${length}::int))<>''
      and (select count(*) from workspace.cv_claims)<200
      on conflict(tenant,revision,start_at,span_length,kind) do nothing returning id),
      invalidate as (update workspace.radar_control set revision=revision+1 where exists(select 1 from added))
      select id from added`;
    if (row) return reply(row, 201);
    const [existing] =
      await db`select id from workspace.cv_claims where revision=${revision} and start_at=${start} and span_length=${length} and kind=${kind}`;
    return existing ? reply(existing) : fail(422, "claim");
  }
  if (route === "cv/revoke") {
    const parsed = z.strictObject({ id: z.uuid() }).safeParse(body);
    if (!parsed.success) return fail(422, "claim");
    const [row] =
      await db`with removed as (delete from workspace.cv_claims where id=${parsed.data.id} returning id),
      invalidate as (update workspace.radar_control set revision=revision+1 where exists(select 1 from removed))
      select id from removed`;
    return row ? reply(true) : fail(404, "claim");
  }
  return fail(404, "route");
}
