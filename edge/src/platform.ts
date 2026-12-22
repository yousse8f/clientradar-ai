import type { DB, Env } from "./index.ts";
export const defaults = {
  registration: false,
  google: true,
  cv: true,
  portfolio: true,
  discovery: true,
  remote: true,
  startup: true,
  freelance: true,
  integrations: true,
  emailGeneration: false,
  sending: false,
  reports: true,
  scheduled: true,
  maintenance: false,
  aiLimit: 3,
  discoveryLimit: 4,
  provider: "workers-ai",
  model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  hours: [1, 7, 13, 19],
  announcement: "",
  plans: [],
  disabledSources: [] as number[],
};
export type Actor = {
  id: string;
  email: string;
  role: string;
  legacy: boolean;
  overrides: any;
  fresh: boolean;
  google?: string;
  subject: string;
  issued?: number;
  expires?: number;
  device?: string;
  sessionId?: string;
};
export async function settings(db: DB) {
  const [row] =
    await db`select value from public.radar_settings where key='platform'`;
  return { ...defaults, ...row?.value };
}
export function policy(config: any, a: Actor) {
  const merged = { ...config, ...a.overrides };
  for (const key of Object.keys(defaults))
    if (config[key] === false) merged[key] = false;
  delete merged.denied;
  return merged;
}
export function scoped(db: DB, id: string, legacy = false): DB {
  if (!id) throw Error();
  // Both statements run on the same connection. SET LOCAL expires at commit/rollback.
  return (async (parts: TemplateStringsArray, ...args: any[]) => {
    const result = await db.transaction([
      db`select set_config('radar.uid',${id},true),set_config('search_path',${legacy ? "public" : "workspace,public"},true)`,
      db(parts, ...args),
    ]);
    return result[1];
  }) as unknown as DB;
}
export async function init(db: DB) {
  await db`with p as(insert into workspace.profiles default values on conflict do nothing) insert into workspace.radar_control default values on conflict do nothing`;
}
export function googleReady(env: Env, mail = false) {
  return !!(
    env.APP_ORIGIN &&
    (mail
      ? env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.MAIL_KEY
      : env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
  );
}
export function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export const fail = (status: number, error: string) => reply({ error }, status);
export async function event(
  db: DB,
  actor: string | null,
  action: string,
  kind = "security",
  target: string | null = null,
) {
  await db`insert into public.radar_events(actor,action,kind,target) values(${actor},${action},${kind},${target})`;
}
