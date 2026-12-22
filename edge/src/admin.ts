import { z } from "zod";
import {
  defaults,
  event,
  fail,
  reply,
  scoped,
  settings,
  type Actor,
} from "./platform.ts";
import type { DB, Env } from "./index.ts";
const roles = z.enum(["user", "support", "platform", "super"]);
const support = ["overview.read", "users.read", "health.read"];
const platform = [
  ...support,
  "users.status",
  "jobs.write",
  "settings.write",
  "logs.read",
];
export const matrix: Record<string, string[]> = {
  user: [],
  support,
  platform,
  super: [...platform, "roles.write", "audit.read"],
};
const restricted = z
  .array(
    z.enum([
      "overview.read",
      "users.read",
      "health.read",
      "users.status",
      "jobs.write",
      "settings.write",
      "logs.read",
      "roles.write",
      "audit.read",
    ]),
  )
  .max(9);
const switches = z.strictObject({
  cv: z.boolean(),
  portfolio: z.boolean(),
  discovery: z.boolean(),
  remote: z.boolean(),
  startup: z.boolean(),
  freelance: z.boolean(),
  integrations: z.boolean(),
  emailGeneration: z.boolean(),
  sending: z.boolean(),
  reports: z.boolean(),
  scheduled: z.boolean(),
  google: z.boolean(),
  aiLimit: z.int().min(0).max(12),
  discoveryLimit: z.int().min(0).max(24),
});
const config = switches.extend({
  supportEmail: z.email().max(254).nullable().optional(),
  registration: z.boolean(),
  maintenance: z.boolean(),
  provider: z.enum(["workers-ai", "groq"]),
  model: z.enum([
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    "openai/gpt-oss-20b",
  ]),
  hours: z.array(z.int().min(0).max(23)).max(6),
  announcement: z.string().max(500),
  plans: z
    .array(
      z.strictObject({
        name: z.string().min(1).max(50),
        aiLimit: switches.shape.aiLimit,
        discoveryLimit: switches.shape.discoveryLimit,
      }),
    )
    .max(12),
  disabledSources: z.array(z.int().nonnegative()).max(100),
});
const id = z.uuid(),
  confirm = z.literal("CONFIRM"),
  job = z.strictObject({
    account: id,
    id: z.int().positive(),
    state: z.enum(["paused", "queued", "cancelled"]),
    confirm,
  });
const page = (row: z.ZodType) =>
  z.object({ items: z.array(row), offset: z.number(), limit: z.number() });
const log = page(
  z.object({
    id: z.number(),
    actor: id.nullable(),
    action: z.string(),
    target: z.string().nullable(),
    created: z.string(),
  }),
);
const ok = z.object({ ok: z.literal(true) });
const read = (permission: string, response: z.ZodType) => ({
  permission,
  response,
  body: null,
});
const write = (permission: string, body: z.ZodType) => ({
  permission,
  response: ok,
  body,
});
export const routes: Record<
  string,
  { permission: string; response: z.ZodType; body: z.ZodType | null }
> = {
  "GET overview": read(
    "overview.read",
    z.object({
      users: z.number(),
      disabled: z.number(),
      jobs: z.number(),
      calls: z.number(),
    }),
  ),
  "GET health": read(
    "health.read",
    z.object({ database: z.boolean(), heartbeat: z.string().nullable() }),
  ),
  "GET users": read(
    "users.read",
    page(
      z.object({
        id,
        role: roles,
        disabled: z.boolean(),
        created: z.string(),
        calls: z.number(),
        jobs: z.number(),
        overrides: switches.partial().extend({ denied: restricted.optional() }),
      }),
    ),
  ),
  "GET permissions": read(
    "users.read",
    z.record(z.string(), z.array(z.string())),
  ),
  "PATCH users": write(
    "users.status",
    z.strictObject({ id, disabled: z.boolean(), confirm }),
  ),
  "PATCH permissions": write(
    "roles.write",
    z.strictObject({ id, denied: restricted, confirm }),
  ),
  "PATCH roles": write(
    "roles.write",
    z.strictObject({ id, role: roles, confirm }),
  ),
  "PATCH entitlements": write(
    "settings.write",
    z.strictObject({ id, overrides: switches.partial(), confirm }),
  ),
  "GET settings": read("settings.write", config),
  "PATCH settings": write(
    "settings.write",
    z.strictObject({ changes: config.partial(), confirm }),
  ),
  "GET sources": read(
    "settings.write",
    page(z.object({ id: z.number(), board: z.string(), enabled: z.boolean() })),
  ),
  "GET jobs": read(
    "jobs.write",
    page(
      z.object({
        account: id,
        id: z.number(),
        state: z.string(),
        slot: z.string(),
        attempt: z.number(),
      }),
    ),
  ),
  "PATCH jobs": write("jobs.write", job),
  "GET audit": read("audit.read", log),
  "GET security": read("audit.read", log),
  "GET errors": read("logs.read", log),
};
export async function admin(req: Request, db: DB, env: Env, a: Actor) {
  const url = new URL(req.url),
    resource = url.pathname.slice("/api/v1/admin/".length),
    route = routes[req.method + " " + resource];
  if (!route) return fail(404, "unknown_route");
  if (
    !a.fresh ||
    !matrix[a.role]?.includes(route.permission) ||
    a.overrides.denied?.includes(route.permission)
  ) {
    await event(db, a.id, "admin.denied");
    return fail(403, "permission_or_fresh_login_required");
  }
  const arg = url.searchParams;
  const parsed = z
    .strictObject({
      limit: z.coerce.number().int().min(1).max(100).default(25),
      offset: z.coerce.number().int().min(0).max(100000).default(0),
      q: z.string().max(80).default(""),
    })
    .safeParse(Object.fromEntries(arg));
  if (!parsed.success) return fail(400, "query");
  const { limit, offset, q } = parsed.data,
    filter = "%" + q + "%";
  if (!route.body) {
    if (resource === "overview")
      return reply(
        (
          await db`select count(*)::int users,count(*) filter(where disabled)::int disabled,coalesce(sum(calls),0)::int calls,coalesce(sum(jobs),0)::int jobs from radar_ops`
        )[0],
      );
    if (resource === "health")
      return reply(
        (await db`select true as database,heartbeat from radar_control`)[0],
      );
    if (resource === "permissions") return reply(matrix);
    if (resource === "settings") return reply(await settings(db));
    const items =
      resource === "users"
        ? await db`select a.id,a.role,a.disabled,a.created,a.overrides,o.calls,o.jobs from radar_accounts a join radar_ops o using(id) where a.id::text ilike ${filter} or a.role ilike ${filter} order by created desc,a.id limit ${limit} offset ${offset}`
        : resource === "sources"
          ? await db`select id,board,enabled=1 enabled from sources where kind in ('greenhouse','lever','lever-eu','ashby','smartrecruiters','workable') and board ilike ${filter} order by id limit ${limit} offset ${offset}`
          : resource === "jobs"
            ? await db`select * from (select tenant account,id,state,slot,attempt from radar_jobs union all select a.id,q.id,q.state,q.slot,q.attempt from radar_queue q cross join radar_accounts a where a.legacy) j where state ilike ${filter} order by slot desc,id,account limit ${limit} offset ${offset}`
            : await db`select id,actor,action,target,created from radar_events where kind=${resource} and action ilike ${filter} order by id desc limit ${limit} offset ${offset}`;
    return reply({ items, limit, offset });
  }
  if (
    req.headers.get("content-type") !== "application/json" ||
    Number(req.headers.get("content-length") || Infinity) > 8192
  )
    return fail(400, "body");
  const input = route.body.safeParse(await req.json().catch(() => null));
  if (!input.success) return fail(422, "validation");
  const b = input.data as any;
  if (
    String(b.id).toLowerCase() === a.id.toLowerCase() ||
    (b.account === a.id && resource !== "jobs")
  )
    return fail(403, "self_change");
  const target = String(
    b.account || b.id || Object.keys(b.changes).sort().join(","),
  );
  // Audit attempted writes even when a precondition fails.
  await event(db, a.id, resource + ".requested", "audit", target);
  let rows;
  if (resource === "settings") {
    const next = { ...(await settings(db)), ...b.changes };
    if (
      !Object.keys(b.changes).length ||
      (next.provider === "groq" &&
        (!env.GROQ_KEY || next.model !== "openai/gpt-oss-20b")) ||
      (next.provider === "workers-ai" && next.model !== defaults.model)
    )
      return fail(422, "provider");
    rows =
      await db`insert into radar_settings(key,value) values('platform',${JSON.stringify(b.changes)}::jsonb) on conflict(key) do update set value=radar_settings.value||excluded.value returning key`;
  } else if (resource === "permissions") {
    rows =
      await db`update radar_accounts set overrides=jsonb_set(overrides,'{denied}',${JSON.stringify(b.denied)}::jsonb),invalid_before=now() where id=${b.id} and not legacy returning id`;
  } else if (resource === "jobs") {
    const [account] =
      await db`select legacy from radar_accounts where id=${b.account}`;
    if (!account) return fail(404, "account");
    const local = account.legacy ? db : scoped(db, b.account);
    rows =
      await local`update radar_queue set state=${b.state},attempt=case when state='failed' then 0 else attempt end where id=${b.id} and case ${b.state} when 'queued' then state in ('paused','failed') when 'paused' then state in ('running','queued') else state in ('queued','running','paused') end returning id`;
  } else {
    rows =
      await db`update radar_accounts set role=coalesce(${b.role ?? null},role),disabled=coalesce(${b.disabled ?? null},disabled),overrides=coalesce(${b.overrides ? JSON.stringify(b.overrides) : null}::jsonb||jsonb_strip_nulls(jsonb_build_object('denied',overrides->'denied')),overrides),invalid_before=case when ${resource !== "entitlements"} then now() else invalid_before end where id=${b.id} and not legacy and (role='user' or ${a.role === "super"}) returning id`;
  }
  if (!rows.length) return fail(409, "protected_or_changed");
  await event(db, a.id, resource + ".applied", "audit", target);
  return reply({ ok: true });
}
