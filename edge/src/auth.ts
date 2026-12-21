import { request } from "./network.ts";
import type { Env } from "./index.ts";
const cookie = "__Host-radar";
function session(req: Request) {
  const raw = req.headers
    .get("cookie")
    ?.split(/; */)
    .find((x) => x.startsWith(cookie + "="))
    ?.slice(cookie.length + 1);
  if (!raw || raw.length > 2048) return "";
  try {
    const value = atob(raw);
    return /^[a-z0-9_.-]+session[_-]token=[^;\s]+$/i.test(value) ? value : "";
  } catch {
    return "";
  }
}
async function call(req: Request, env: Env, path: string, data?: unknown) {
  const origin = new URL(req.url).origin;
  return request(env.AUTH_URL + "/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      Origin: origin,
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
export async function auth(req: Request, env: Env, action: string) {
  const reply = (status: number, value?: string) => {
    const headers = new Headers({ "Cache-Control": "no-store" });
    if (value !== undefined)
      headers.set(
        "Set-Cookie",
        cookie +
          "=" +
          value +
          "; Path=/; Max-Age=" +
          (value ? 28800 : 0) +
          "; HttpOnly; Secure; SameSite=Strict",
      );
    return Response.json(status === 200, { status, headers });
  };
  if (action === "logout") {
    if (session(req)) await call(req, env, "sign-out", {}).catch(() => null);
    return reply(200, "");
  }
  if (!env.OWNER_ID || !env.AUTH_URL || !env.OWNER_EMAIL) return reply(503);
  if (
    req.headers.get("content-type") !== "application/json" ||
    Number(req.headers.get("content-length") || Infinity) > 2048
  )
    return reply(400);
  const { email, otp, password } = (await req.json()) as any;
  if (
    typeof email !== "string" ||
    email.trim().toLowerCase() !== env.OWNER_EMAIL.toLowerCase()
  )
    return reply(["code", "recovery"].includes(action) ? 200 : 401);
  const routes: Record<string, [string, unknown]> = {
    code: [
      "email-otp/send-verification-otp",
      { email: env.OWNER_EMAIL, type: "sign-in" },
    ],
    verify: ["sign-in/email-otp", { email: env.OWNER_EMAIL, otp }],
    login: ["sign-in/email", { email: env.OWNER_EMAIL, password }],
    recovery: ["email-otp/request-password-reset", { email: env.OWNER_EMAIL }],
    reset: [
      "email-otp/reset-password",
      { email: env.OWNER_EMAIL, otp, password },
    ],
  };
  if (!Object.hasOwn(routes, action)) return reply(404);
  const [path, data] = routes[action];
  const r = await call(req, env, path, data);
  if (!r.ok) return reply(r.status === 429 ? 429 : r.status >= 500 ? 503 : 401);
  if (!["verify", "login"].includes(action)) return reply(200);
  const user = ((await r.json()) as any)?.user;
  if (!allowed(user, env)) return reply(401);
  const signed = r.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => /session[_-]token=/i.test(c))
    .join("; ");
  if (!signed) return reply(503);
  return reply(200, btoa(signed));
}
