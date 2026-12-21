import * as oauth from "oauth4webapi";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { token, digest } from "./auth.ts";
import {
  fail,
  event,
  googleReady,
  policy,
  reply,
  type Actor,
} from "./platform.ts";
import type { DB, Env } from "./index.ts";
const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
const flow = "__Host-flow",
  scope = "https://www.googleapis.com/auth/gmail.metadata";
const encode = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const decode = (v: string) => Uint8Array.from(atob(v), (s) => s.charCodeAt(0));
async function vault(env: Env, id: string, text: string, open = false) {
  const key = await crypto.subtle.importKey(
    "raw",
    decode(env.MAIL_KEY!),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const b = open ? decode(text) : crypto.getRandomValues(new Uint8Array(12));
  const params = {
    name: "AES-GCM",
    iv: b.slice(0, 12),
    additionalData: new TextEncoder().encode(id + ":gmail"),
  };
  if (open)
    return new TextDecoder().decode(
      await crypto.subtle.decrypt(params, key, b.slice(12)),
    );
  return encode(
    new Uint8Array([
      ...b,
      ...new Uint8Array(
        await crypto.subtle.encrypt(
          params,
          key,
          new TextEncoder().encode(text),
        ),
      ),
    ]),
  );
}
export async function connectGoogle(
  req: Request,
  db: DB,
  env: Env,
  a: Actor | null,
  config: any,
  purpose: string,
) {
  if (purpose !== "google" && !a?.fresh) return fail(403, "reauthenticate");
  if (purpose === "unlink") {
    if (!a?.subject.startsWith("neon:") || token(req).startsWith("g."))
      return fail(403, "use_password");
    await db`with changed as(update radar_accounts set google=null where id=${a.id}) delete from radar_sessions where account=${a.id}`;
    await event(db, a.id, "google.unlink");
    return reply(true);
  }
  if (purpose === "disconnect" && a) {
    const [mail] =
      await db`select cipher from workspace.mailboxes where provider='gmail'`;
    if (mail) {
      const r = await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        body: new URLSearchParams({
          token: await vault(env, a.id, mail.cipher, true),
        }),
        redirect: "error",
      });
      if (!r.ok) return fail(502, "revocation_failed");
      await db`delete from workspace.mailboxes where provider='gmail'`;
      await event(db, a.id, "gmail.revoked");
    }
    return reply(true);
  }
  const gmail = purpose === "gmail";
  if (
    !googleReady(env, gmail) ||
    !(gmail ? config.integrations : config.google) ||
    new URL(req.url).origin !== env.APP_ORIGIN
  )
    return fail(403, "disabled");
  const state = oauth.generateRandomState(),
    nonce = oauth.generateRandomNonce(),
    verifier = oauth.generateRandomCodeVerifier(),
    binding = oauth.generateRandomState();
  await db`insert into radar_flows(hash,purpose,nonce,verifier,account,expires) values(${await digest(binding + ":" + state)},${purpose},${nonce},${verifier},${purpose === "google" ? null : a!.id},now()+interval '5 minutes')`;
  const params = new URLSearchParams({
    client_id: (gmail ? env.GMAIL_CLIENT_ID : env.GOOGLE_CLIENT_ID)!,
    redirect_uri: env.APP_ORIGIN + "/api/auth/callback",
    response_type: "code",
    scope: gmail ? "openid email " + scope : "openid email",
    state,
    nonce,
    code_challenge: await oauth.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
    ...(gmail
      ? { access_type: "offline", prompt: "consent" }
      : { prompt: "select_account" }),
  });
  const r = reply({
    url: "https://accounts.google.com/o/oauth2/v2/auth?" + params,
  });
  r.headers.set(
    "Set-Cookie",
    flow +
      "=" +
      binding +
      "; Path=/; Secure; HttpOnly; Max-Age=300; SameSite=Lax",
  );
  return r;
}
export async function callback(
  req: Request,
  db: DB,
  env: Env,
  config: any,
  scopeDb: (id: string) => DB,
) {
  const url = new URL(req.url),
    state = url.searchParams.get("state"),
    code = url.searchParams.get("code"),
    binding = token(req, flow);
  if (!state || !code || !binding || url.origin !== env.APP_ORIGIN)
    return fail(400, "callback");
  const [f] =
    await db`delete from radar_flows where hash=${await digest(binding + ":" + state)} and expires>now() returning *`;
  if (!f) return fail(400, "state");
  const mail = f.purpose === "gmail";
  const [account] = f.account
    ? await db`select * from radar_accounts where id=${f.account} and not disabled and invalid_before<${f.expires}::timestamptz-interval '5 minutes'`
    : [];
  if (f.account && !account) return fail(403, "account");
  const rules = account ? policy(config, account as Actor) : config;
  if (!(mail ? rules.integrations : rules.google) || !googleReady(env, mail))
    return fail(403, "disabled");
  const client_id = (mail ? env.GMAIL_CLIENT_ID : env.GOOGLE_CLIENT_ID)!;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    redirect: "error",
    body: new URLSearchParams({
      code,
      client_id,
      client_secret: (mail
        ? env.GMAIL_CLIENT_SECRET
        : env.GOOGLE_CLIENT_SECRET)!,
      grant_type: "authorization_code",
      redirect_uri: env.APP_ORIGIN + "/api/auth/callback",
      code_verifier: f.verifier,
    }),
  });
  if (!r.ok) return fail(401, "exchange");
  const data = (await r.json()) as any;
  const { payload: p } = await jwtVerify(data.id_token, keys, {
    algorithms: ["RS256"],
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: client_id,
    requiredClaims: ["exp", "iat", "sub", "nonce", "email"],
  });
  if (
    p.nonce !== f.nonce ||
    p.email_verified !== true ||
    typeof p.email !== "string" ||
    !p.sub ||
    (p.azp && p.azp !== client_id)
  )
    return fail(401, "identity");
  const email = p.email.toLowerCase();
  const out = new Response(null, {
    status: 303,
    headers: {
      Location: "/#connected",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Set-Cookie":
        flow + "=; Secure; HttpOnly; Path=/; Max-Age=0; SameSite=Lax",
    },
  });
  if (mail) {
    if (!data.refresh_token || !data.scope?.split(" ").includes(scope))
      return fail(403, "consent");
    const local = scopeDb(account.id);
    await local`insert into workspace.mailboxes(provider,cipher) values('gmail',${await vault(env, account.id, data.refresh_token)}) on conflict(tenant,provider) do update set cipher=excluded.cipher`;
  } else if (f.purpose === "link") {
    if (account.email !== email || account.google) return fail(403, "identity");
    await db`update radar_accounts set google=${p.sub} where id=${account.id} and google is null`;
  } else {
    if (config.registration && email !== env.OWNER_EMAIL.toLowerCase())
      await db`insert into radar_accounts(subject,email,google) values(${"google:" + p.sub},${email},${p.sub}) on conflict do nothing`;
    const [a] =
      await db`select * from radar_accounts where google=${p.sub} and email=${email} and not disabled`;
    if (!a || !policy(config, a as Actor).google)
      return fail(403, "link_from_settings");
    const session = "g." + oauth.generateRandomState();
    await db`insert into radar_sessions(hash,account,expires) values(${await digest(session)},${a.id},now()+interval '1 hour')`;
    out.headers.append(
      "Set-Cookie",
      "__Host-radar=" +
        session +
        "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=3600",
    );
    f.account = a.id;
  }
  await event(db, f.account, f.purpose + ".success");
  return out;
}
