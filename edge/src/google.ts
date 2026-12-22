import * as oauth from "oauth4webapi";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { request } from "./network.ts";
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
export const composeScope = "https://www.googleapis.com/auth/gmail.compose";
function mailScope(env:Env) {
  return env.GMAIL_COMPOSE_APPROVED==="true" ? composeScope : scope;
}
const encode = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const decode = (v: string) => Uint8Array.from(atob(v), (s) => s.charCodeAt(0));
async function vault(
  env: Env,
  id: string,
  text: string,
  open = false,
  provider = "gmail",
) {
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
    additionalData: new TextEncoder().encode(id + ":" + provider),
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
export async function gmailDraftToken(env:Env,db:DB,actor:Actor){
  if(env.GMAIL_COMPOSE_APPROVED!=="true"||!googleReady(env,true))return null;
  const [mail]=await db`select cipher from workspace.mailboxes where provider='gmail' and capability='compose'`;
  if(!mail)return null;
  const response=await request("https://oauth2.googleapis.com/token",{
    method:"POST",body:new URLSearchParams({
      client_id:env.GMAIL_CLIENT_ID!,client_secret:env.GMAIL_CLIENT_SECRET!,
      grant_type:"refresh_token",refresh_token:await vault(env,actor.id,mail.cipher,true),
    }),
  });
  if(!response.ok)return null;
  const data=await response.json() as {scope?:string;access_token?:string};
  return (!data.scope||data.scope.split(" ").includes(composeScope)) && typeof data.access_token==="string"?data.access_token:null;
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
      const r = await request("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        body: new URLSearchParams({
          token: await vault(env, a.id, mail.cipher, true),
        }),
      });
      if (!r.ok) return fail(502, "revocation_failed");
      await db`delete from workspace.mailboxes where provider='gmail'`;
      await event(db, a.id, "gmail.revoked");
    }
    return reply(true);
  }
  const github = purpose === "github";
  const ghReady = !!(
    env.GITHUB_CLIENT_ID &&
    env.GITHUB_CLIENT_SECRET &&
    env.MAIL_KEY
  );
  if (purpose === "github-disconnect" && a) {
    if (!ghReady) return fail(503, "configuration");
    const [item] =
      await db`select cipher from workspace.mailboxes where provider='github'`;
    if (item) {
      const r = await request(
        "https://api.github.com/applications/" +
          encodeURIComponent(env.GITHUB_CLIENT_ID!) +
          "/grant",
        {
          method: "DELETE",
          headers: {
            Authorization:
              "Basic " +
              btoa(env.GITHUB_CLIENT_ID + ":" + env.GITHUB_CLIENT_SECRET),
            "User-Agent": "ClientRadar",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            access_token: await vault(env, a.id, item.cipher, true, "github"),
          }),
        },
      );
      if (!r.ok && r.status !== 404) return fail(502, "revocation_failed");
      await db`delete from workspace.mailboxes where provider='github'`;
      await event(db, a.id, "github.revoked");
    }
    return reply(true);
  }
  const gmail = purpose === "gmail";
  if (
    !(github ? ghReady : googleReady(env, gmail)) ||
    !(gmail || github ? config.integrations : config.google) ||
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
    scope: gmail ? "openid email " + mailScope(env) : "openid email",
    state,
    nonce,
    code_challenge: await oauth.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
    ...(gmail
      ? { access_type: "offline", prompt: "consent" }
      : { prompt: "select_account" }),
  });
  if (github) {
    params.set("client_id", env.GITHUB_CLIENT_ID!);
    params.set("scope", "read:user");
    params.delete("nonce");
    params.delete("prompt");
  }
  const r = reply({
    url:
      (github
        ? "https://github.com/login/oauth/authorize?"
        : "https://accounts.google.com/o/oauth2/v2/auth?") + params,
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
  trace = { stage: "callback" },
) {
  const url = new URL(req.url),
    state = url.searchParams.get("state"),
    code = url.searchParams.get("code"),
    binding = token(req, flow);
  if (url.searchParams.has("error")) return fail(400, "provider_denied");
  if (!binding) return fail(400, "missing_binding");
  if (!state || !code || url.origin !== env.APP_ORIGIN)
    return fail(400, "callback");
  trace.stage = "state_lookup";
  const [f] =
    await db`delete from radar_flows where hash=${await digest(binding + ":" + state)} and expires>now() returning *`;
  if (!f) return fail(400, "state");
  const mail = f.purpose === "gmail";
  const [account] = f.account
    ? await db`select * from radar_accounts where id=${f.account} and not disabled and invalid_before<${f.expires}::timestamptz-interval '5 minutes'`
    : [];
  if (f.account && !account) return fail(403, "account");
  const rules = account ? policy(config, account as Actor) : config;
  if (f.purpose === "github") {
    if (
      !account ||
      !rules.integrations ||
      !env.GITHUB_CLIENT_ID ||
      !env.GITHUB_CLIENT_SECRET ||
      !env.MAIL_KEY
    )
      return fail(403, "disabled");
    trace.stage = "github";
    const r = await request("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "User-Agent": "ClientRadar" },
      body: new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        code_verifier: f.verifier,
        redirect_uri: env.APP_ORIGIN + "/api/auth/callback",
      }),
    });
    const result = r.ok ? ((await r.json()) as any) : null;
    if (!result?.access_token || result.scope !== "read:user")
      return fail(401, "consent");
    const local = scopeDb(account.id);
    await local`insert into workspace.mailboxes(provider,cipher) values('github',${await vault(env, account.id, result.access_token, false, "github")}) on conflict(tenant,provider) do update set cipher=excluded.cipher`;
    await event(db, account.id, "github.connected");
    return new Response(null, {
      status: 303,
      headers: {
        Location: "/#connections",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "Set-Cookie":
          flow + "=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax",
      },
    });
  }
  if (!(mail ? rules.integrations : rules.google) || !googleReady(env, mail))
    return fail(403, "disabled");
  const client_id = (mail ? env.GMAIL_CLIENT_ID : env.GOOGLE_CLIENT_ID)!;
  trace.stage = "token_transport";
  // request() uses manual redirect mode. Never forward the code or secret.
  const r = await request("https://oauth2.googleapis.com/token", {
    method: "POST",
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
  if (r.status >= 300 && r.status < 400) return fail(401, "token_redirect");
  if (!r.ok) {
    const provider = (await r.json().catch(() => null)) as any;
    switch (provider?.error) {
      case "invalid_client":
        return fail(401, "invalid_client");
      case "invalid_grant":
        return fail(401, "invalid_grant");
      case "redirect_uri_mismatch":
        return fail(401, "redirect_mismatch");
      default:
        return fail(401, "token_rejected");
    }
  }
  trace.stage = "token_response";
  const data = (await r.json()) as any;
  trace.stage = "id_token";
  const { payload: p } = await jwtVerify(data.id_token, keys, {
    algorithms: ["RS256"],
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: client_id,
    requiredClaims: ["exp", "iat", "sub", "nonce", "email"],
  });
  if (p.nonce !== f.nonce) return fail(401, "nonce");
  if (
    p.email_verified !== true ||
    typeof p.email !== "string" ||
    typeof p.sub !== "string" ||
    !p.sub ||
    (p.azp && p.azp !== client_id)
  )
    return fail(401, "identity");
  trace.stage = "account_lookup";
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
    if (!data.refresh_token || !data.scope?.split(" ").includes(mailScope(env)))
      return fail(403, "consent");
    trace.stage = "mailbox";
    const local = scopeDb(account.id);
    await local`insert into workspace.mailboxes(provider,cipher,capability)
      values('gmail',${await vault(env, account.id, data.refresh_token)},${mailScope(env)===composeScope?"compose":"metadata"})
      on conflict(tenant,provider) do update set cipher=excluded.cipher,capability=excluded.capability`;
  } else if (f.purpose === "link") {
    if (account.email !== email || account.google) return fail(403, "identity");
    trace.stage = "link";
    const linked =
      await db`update radar_accounts set google=${p.sub} where id=${account.id} and google is null and not disabled returning id`;
    if (!linked.length) return fail(403, "identity");
  } else {
    if (config.registration && email !== env.OWNER_EMAIL.toLowerCase())
      await db`insert into radar_accounts(subject,email,google) values(${"google:" + p.sub},${email},${p.sub}) on conflict do nothing`;
    const [a] =
      await db`select * from radar_accounts where google=${p.sub} and email=${email} and not disabled`;
    if (!a || !policy(config, a as Actor).google)
      return fail(403, "link_from_settings");
    trace.stage = "session";
    const session = "g." + oauth.generateRandomState();
    await db`insert into radar_sessions(hash,account,expires) values(${await digest(session)},${a.id},now()+interval '1 hour')`;
    out.headers.append(
      "Set-Cookie",
      "__Host-radar=" +
        session +
        "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=3600",
    );
  }
  if (f.account)
    await event(db, f.account, mail ? "gmail.connected" : "google.linked");
  return out;
}

// Never log provider responses, request URLs, headers, exception messages or identities.
export async function googleCallback(
  req: Request,
  db: DB,
  env: Env,
  config: any,
  scopeDb: (id: string) => DB,
) {
  const id = crypto.randomUUID();
  const trace = { stage: "callback" };
  let outcome: string, response: Response | undefined;
  try {
    const result = await callback(req, db, env, config, scopeDb, trace);
    if (result.status === 303) {
      response = result;
      outcome = "success";
    } else {
      const reason = ((await result.json()) as { error: string }).error;
      outcome = reason === "link_from_settings" ? "link_required" : reason;
    }
  } catch (e) {
    const code = (e as { code?: string })?.code;
    const allowed = [
      "ERR_JWT_EXPIRED",
      "ERR_JWT_CLAIM_VALIDATION_FAILED",
      "ERR_JWS_SIGNATURE_VERIFICATION_FAILED",
      "ERR_JWKS_NO_MATCHING_KEY",
      "ERR_JWKS_TIMEOUT",
      "23505",
      "42501",
    ];
    outcome =
      typeof code === "string" && allowed.includes(code) ? code : "exception";
  }
  console.info(
    JSON.stringify({
      event: "oauth_callback",
      correlationId: id,
      stage: trace.stage,
      outcome,
    }),
  );
  await event(
    db,
    null,
    "oauth." + trace.stage + "." + outcome,
    "security",
    id,
  ).catch(() => console.error("oauth_audit_failed", id));
  if (!response) {
    const page = outcome === "link_required" ? "link" : "denied";
    response = new Response(null, {
      status: 303,
      headers: {
        Location: "/#" + page + "?ref=" + id,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  }
  response.headers.set("X-Request-ID", id);
  return response;
}
