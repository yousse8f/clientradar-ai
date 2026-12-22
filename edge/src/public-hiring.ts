import { z } from "zod";
import type { DB } from "./index.ts";
import { sourceJson, reason } from "./network.ts";
import { sourceDelay } from "./source-health.ts";

const searchResult = z.object({
  hits: z
    .array(
      z.object({
        objectID: z.string().regex(/^\d+$/),
        title: z.string(),
        author: z.string(),
      }),
    )
    .max(5),
});
const storySchema = z.object({
  id: z.int(),
  type: z.literal("story"),
  by: z.literal("whoishiring"),
  kids: z.array(z.int().positive()).max(5000).default([]),
});
const commentSchema = z.object({
  id: z.int(),
  parent: z.int(),
  type: z.literal("comment"),
  text: z.string().optional(),
  time: z.int(),
  dead: z.boolean().optional(),
  deleted: z.boolean().optional(),
});
export function announcedCompany(html: string) {
  const excerpt = html.slice(0, 2400);
  if (
    !/\b(hiring|engineers?|developers?|frontend|backend|design|software)\b/i.test(
      excerpt.replace(/<[^>]*>/g, " "),
    )
  )
    return null;
  for (const match of excerpt.matchAll(/href="([^"<>{} ]+)"/g)) {
    let url: URL;
    try {
      url = new URL(match[1].replace(/&#x2f;|&#47;/gi, "/"));
    } catch {
      continue;
    }
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname)
    )
      continue;
    const domain = url.hostname.replace(/^www\./, "");
    if (
      /(^|\.)(ycombinator\.com|github\.com|linkedin\.com|twitter\.com|x\.com|google\.com|ashbyhq\.com|lever\.co|greenhouse\.io|workable\.com|notion\.site|docs\.google\.com|forms\.gle)(\.|$)/i.test(
        domain,
      )
    )
      continue;
    return { domain, website: url.origin };
  }
  return null;
}

export async function publicHiringIntake(db: DB) {
  const key = "hn-whoishiring";
  const [lease] = await db`insert into public.source_health(key,next_at)
    values(${key},now()+interval '5 minutes') on conflict(key)
    do update set next_at=excluded.next_at,updated=now() where source_health.next_at<=now()
    returning cursor,consecutive_failures`;
  if (!lease) return;
  try {
    const existing =
      typeof lease.cursor === "string"
        ? lease.cursor.match(/^(\d+):(\d+)$/)
        : null;
    const payload = searchResult.parse(
      await sourceJson(
        "https://hn.algolia.com/api/v1/search_by_date?query=Who%20is%20hiring&tags=story%2Cauthor_whoishiring&hitsPerPage=5&attributesToRetrieve=objectID,title,author&attributesToHighlight=",
        {},
        32000,
      ),
    );
    const newest = payload.hits.find(
      (row) =>
        row.author === "whoishiring" &&
        /^Ask HN: Who is hiring\?/i.test(row.title),
    );
    if (!newest) throw Error("hiring thread");
    const root = "https://hacker-news.firebaseio.com/v0/item/";
    const story = storySchema.parse(
      await sourceJson(root + newest.objectID + ".json", {}, 64000),
    );
    if (String(story.id) !== newest.objectID) throw Error("thread identity");
    const cursor = existing?.[1] === newest.objectID ? Number(existing[2]) : 0;
    const ids = story.kids.slice(cursor, cursor + 6);
    const leads = [];
    for (const id of ids) {
      const result = commentSchema.safeParse(
        await sourceJson(root + id + ".json", {}, 24000),
      );
      if (!result.success) continue;
      const row = result.data;
      if (
        row.id !== id ||
        row.parent !== story.id ||
        row.dead ||
        row.deleted ||
        !row.text ||
        row.time * 1000 < Date.now() - 40 * 86400000
      )
        continue;
      const found = announcedCompany(row.text);
      if (found)
        leads.push({
          ...found,
          source: "https://news.ycombinator.com/item?id=" + id,
          posted: new Date(row.time * 1000).toISOString(),
        });
    }
    await db`with added as (
      insert into public.public_hiring_leads(source,domain,website,posted)
      select x.* from jsonb_to_recordset(${JSON.stringify(leads)}::jsonb) x(source text,domain text,website text,posted timestamptz)
      on conflict(source) do update set observed=now()
    ) update public.source_health set cursor=${newest.objectID + ":" + (cursor + ids.length)},last_success=now(),
      successes=successes+1,last_failure=null,consecutive_failures=0,next_at=now()+interval '1 day',updated=now()
      where key=${key}`;
  } catch (error) {
    await db`update public.source_health set failures=failures+1,consecutive_failures=consecutive_failures+1,last_failure=${reason(error)},
      next_at=now()+make_interval(secs=>${Math.max(21600, sourceDelay(key, error, lease.consecutive_failures + 1))}),updated=now() where key=${key}`;
  }
}
