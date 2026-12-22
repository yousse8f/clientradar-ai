import { request } from "./network.ts";
import type { Env } from "./index.ts";
const cookie = "__Host-radar";
export function session(req: Request) {
  const raw = req.headers
    .get("cookie")
    ?.split(/; */)
    .find((x) => x.startsWith(cookie + "="))
    ?.slice(cookie.length + 1);
  if (!raw || raw.length > 2048) return "";
  try {
    const value = atob(raw);
    if (btoa(value) !== raw) return "";
    return /^[a-z0-9_.-]+session[_-]token=[^;\s]+$/i.test(value) ? value : "";
  } catch {
    return "";
  }
}
export async function call(
  req: Request,
  env: Env,
  path: string,
  data?: unknown,
) {
  const origin = new URL(req.url).origin;
  return request(env.AUTH_URL + "/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      Origin: env.APP_ORIGIN || origin,
      "Content-Type": "application/json",
      Cookie: session(req),
      "X-Forwarded-For": req.headers.get("CF-Connecting-IP") || "",
    },
    body: data ? JSON.stringify(data) : undefined,
  });
}
function allowed(user: any, env: Env) {
  return (
    !!env.OWNER_ID &&
    user?.id === env.OWNER_ID &&
    user.emailVerified === true &&
    user.email?.toLowerCase() === env.OWNER_EMAIL.toLowerCase()
  );
}
export async function owner(req: Request, env: Env) {
  if (!session(req)) return false;
  const r = await call(req, env, "get-session");
  return r.ok && allowed(((await r.json()) as any)?.user, env);
}
export async function auth(
  req: Request,
  env: Env,
  action: string,
  db?: DB,
  registration = false,
) {
  let remember = false;
  const reply = (status: number, value?: string) => {
    const headers = new Headers({ "Cache-Control": "no-store" });
    if (value !== undefined)
      headers.set(
        "Set-Cookie",
        cookie +
          "=" +
          value +
          "; Path=/; Max-Age=" +
          (value ? (remember ? 28800 : 3600) : 0) +
          "; HttpOnly; Secure; SameSite=Strict",
      );
    return Response.json(status === 200, { status, headers });
  };
  if (action === "logout") {
    if (db && token(req)) {
      const a = await principal(req, db, env, false).catch(() => null);
      if (a) {
        const { scoped } = await import("./platform.ts");
        await scoped(
          db,
          a.id,
          a.legacy,
        )`update workspace.devices set revoked=true where signature=${await deviceSignature(req, a)}`;
        await event(db, a.id, "session.logout");
      }
    }
    if (db && token(req))
      await db`delete from radar_sessions where hash=${await digest(token(req))}`;
    if (session(req)) await call(req, env, "sign-out", {}).catch(() => null);
    const r = reply(200, "");
    r.headers.append(
      "Set-Cookie",
      "__Host-flow=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
    );
    return r;
  }
  if (!env.OWNER_ID || !env.AUTH_URL || !env.OWNER_EMAIL) return reply(503);
  if (
    req.headers.get("content-type") !== "application/json" ||
    Number(req.headers.get("content-length") || Infinity) > 2048
  )
    return reply(400);
  const body = (await req.json()) as any;
  if (!body || typeof body !== "object") return reply(400);
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const { otp, password } = body;
  remember = body.remember === "on";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return reply(400);
  if (
    ["reset", "register", "login"].includes(action) &&
    (typeof password !== "string" ||
      password.length > 128 ||
      password.length < (action === "login" ? 1 : 12))
  )
    return reply(400);
  if (
    ["verify", "confirm", "reset"].includes(action) &&
    (typeof otp !== "string" || otp.length > 16)
  )
    return reply(400);
  const quiet = ["code", "recovery", "register", "resend"].includes(action);
  if (action === "register" && !registration) return reply(403);
  if (
    email !== env.OWNER_EMAIL.toLowerCase() &&
    !registration &&
    (!db ||
      !(await db`select id from radar_accounts where email=${email}`).length)
  )
    return reply(quiet ? 200 : 401);
  const routes: Record<string, [string, unknown]> = {
    register: ["sign-up/email", { email, password, name: email.split("@")[0] }],
    resend: [
      "email-otp/send-verification-otp",
      { email, type: "email-verification" },
    ],
    confirm: ["email-otp/verify-email", { email, otp }],
    code: ["email-otp/send-verification-otp", { email, type: "sign-in" }],
    verify: ["sign-in/email-otp", { email, otp }],
    login: ["sign-in/email", { email, password }],
    recovery: ["email-otp/request-password-reset", { email }],
    reset: ["email-otp/reset-password", { email, otp, password }],
  };
  if (!Object.hasOwn(routes, action)) return reply(404);
  const [path, data] = routes[action];
  const r = await call(req, env, path, data);
  if (!r.ok && db) await event(db, null, "auth.failed");
  if (!r.ok)
    return reply(
      quiet && r.status < 500 && r.status !== 429
        ? 200
        : r.status === 429
          ? 429
          : r.status >= 500
            ? 503
            : 401,
    );
  if (db && action === "reset")
    await db`update radar_accounts set invalid_before=now() where email=${email}`;
  if (!["verify", "login"].includes(action)) return reply(200);
  const user = ((await r.json()) as any)?.user;
  if (db ? !(await identify(db, user, env, registration)) : !allowed(user, env))
    return reply(401);
  const signed = r.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => /session[_-]token=/i.test(c))
    .join("; ");
  if (!signed) return reply(503);
  return reply(200, btoa(signed));
}

import type { DB } from "./index.ts";
import { event, type Actor } from "./platform.ts";
export function token(req: Request, name = "__Host-radar") {
  return (
    req.headers
      .get("cookie")
      ?.split(/; */)
      .find((s) => s.startsWith(name + "="))
      ?.slice(name.length + 1) || ""
  );
}
export async function digest(v: string) {
  return btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)),
      ),
    ),
  );
}
export async function deviceSignature(req: Request, a: Actor) {
  return digest(a.sessionId ? "neon:" + a.sessionId : token(req));
}
export async function identify(
  db: DB,
  user: any,
  env: Env,
  registration: boolean,
  issued = Date.now(),
): Promise<Actor | null> {
  if (
    !user?.emailVerified ||
    user.emailVerified !== true ||
    typeof user.id !== "string" ||
    typeof user.email !== "string" ||
    !Number.isFinite(issued)
  )
    return null;
  const email = user.email.toLowerCase(),
    legacy = allowed(user, env);
  if (
    !legacy &&
    (email === env.OWNER_EMAIL.toLowerCase() || user.id === env.OWNER_ID)
  )
    return null;
  const subject = "neon:" + user.id;
  if (legacy || registration)
    await db`insert into radar_accounts(subject,email,legacy,role,overrides) values(${subject},${email},${legacy},${legacy ? "super" : "user"},${legacy ? '{"aiLimit":12,"discoveryLimit":24}' : "{}"}::jsonb) on conflict do nothing`;
  const [a] =
    await db`select *,to_timestamp(${issued}/1000.0)>now()-interval '15 minutes' fresh from radar_accounts where subject=${subject} and email=${email} and legacy=${legacy} and not disabled and invalid_before<to_timestamp(${issued}/1000.0)`;
  return (a as Actor) || null;
}
export async function principal(
  req: Request,
  db: DB,
  env: Env,
  registration: boolean,
): Promise<Actor | null> {
  if (token(req).startsWith("g.")) {
    const [a] =
      await db`select a.*,s.created session_start,s.expires session_end,s.created>now()-interval '15 minutes' fresh from radar_sessions s join radar_accounts a on a.id=s.account where s.hash=${await digest(token(req))} and s.expires>now() and s.created>a.invalid_before and not a.disabled and a.google is not null`;
    return a
      ? {
          ...(a as Actor),
          issued: +new Date(a.session_start),
          expires: +new Date(a.session_end),
        }
      : null;
  }
  if (!session(req)) return null;
  const r = await call(req, env, "get-session");
  if (!r.ok) return null;
  const data = (await r.json()) as any;
  const issued = Date.parse(data?.session?.createdAt);
  if (
    !(Date.parse(data?.session?.expiresAt) > Date.now()) ||
    !(issued > Date.now() - 28800000)
  )
    return null;
  const actor = await identify(db, data.user, env, registration, issued);
  if (actor) {
    actor.issued = issued;
    if (typeof data.session.id === "string") actor.sessionId = data.session.id;
    actor.expires = Math.min(
      issued + 28800000,
      Date.parse(data.session.expiresAt),
    );
  }
  return actor;
}
