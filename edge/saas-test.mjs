import { track } from "./src/account.ts";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { calculatePKCECodeChallenge } from "oauth4webapi";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { admin } from "./src/admin.ts";
import { api } from "./src/index.ts";
import { scoped, init, defaults, policy } from "./src/platform.ts";
import { principal, auth, identify } from "./src/auth.ts";
import { connectGoogle, callback, googleCallback } from "./src/google.ts";
export async function acceptance(client, env) {
  const migration = readFileSync(new URL("saas.sql", import.meta.url), "utf8");
  await client.query("reset role");
  await client.query(migration);
  await client.query(migration);
  const accountSql = readFileSync(
    new URL("account.sql", import.meta.url),
    "utf8",
  );
  await client.query(accountSql);
  await client.query(accountSql);
  const orchestration = readFileSync(new URL("orchestration.sql", import.meta.url), "utf8");
  await client.query(orchestration);
  await client.query(orchestration);
  const intelligence = readFileSync(new URL("intelligence.sql", import.meta.url), "utf8");
  await client.query(intelligence);
  await client.query(intelligence);
  await client.query("set role radar_v3");
  function db(parts, ...args) {
    const query = {
      text: parts.reduce((q, s, i) => q + (i ? "$" + i : "") + s, ""),
      values: args,
    };
    return {
      then: (yes, no) =>
        client
          .query(query)
          .then((r) => r.rows)
          .then(yes, no),
    };
  }
  db.transaction = async (queries) => {
    await client.query("begin");
    try {
      const results = [];
      for (const q of queries) results.push(await q);
      await client.query("commit");
      return results;
    } catch (e) {
      await client.query("rollback");
      throw e;
    }
  };
  const user = (n) => ({
    id: n,
    email: n + "@example.invalid",
    emailVerified: true,
  });
  const old = globalThis.fetch;
  let current = user("one"),
    expired = false;
  let paths = [];
  globalThis.fetch = async (url) => {
    paths.push(url.split("/").slice(-2).join("/"));
    return Response.json(
      {
        user: current,
        session: {
          createdAt: new Date(),
          expiresAt: new Date(Date.now() + (expired ? -60000 : 60000)),
        },
      },
      {
        headers: {
          "set-cookie":
            "__Secure-neon-auth.session_token=" + current.id + "; HttpOnly",
        },
      },
    );
  };
  const req = (path, body, method = "POST", cookie = "") =>
    new Request("https://test/api/" + path, {
      method: body ? method : "GET",
      headers: {
        cookie,
        "content-type": "application/json",
        "content-length": String(JSON.stringify(body || {}).length),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  const accounts = [];
  for (const n of ["one", "two", "a"]) {
    current = user(n);
    if (n === "a") current.email = env.OWNER_EMAIL;
    const body = {
      email: current.email,
      password: crypto.randomUUID(),
      otp: "123456",
    };
    for (const action of ["register", "confirm", "login"]) {
      const r = await auth(req("auth/" + action, body), env, action, db, true);
      assert.equal(r.status, 200);
      if (action === "login") {
        const cookie = r.headers.get("set-cookie").split(";")[0];
        const session = req("summary", null, "GET", cookie);
        const a = await principal(session, db, env, true);
        assert.ok(a);
        accounts.push(a);
        expired = true;
        assert.equal(await principal(session, db, env, true), null);
        expired = false;
        assert.match(
          (await auth(session, env, "logout", db)).headers.get("set-cookie"),
          /Max-Age=0/,
        );
      }
    }
  }
  const [a, b, root] = accounts;
  assert.equal(root.role, "super");
  const local = (actor) => scoped(db, actor.id, actor.legacy);
  await init(local(a));
  await init(local(b));
  const run = async (actor, path, body, status = 200, rules = defaults) => {
    const pending = [];
    const r = await api(
      req(path, body),
      local(actor),
      env,
      { waitUntil: (p) => pending.push(p) },
      actor,
      rules,
    );
    await Promise.all(pending);
    assert.equal(r.status, status, path);
    return r.json();
  };
  const manage = async (actor, path, body, status = 200) => {
    const r = await admin(
      req("v1/admin/" + path, body, "PATCH"),
      db,
      env,
      actor,
    );
    assert.equal(r.status, status, path);
    return r.json();
  };
  const device = (key, actor) =>
    track(
      req("summary", null, "GET", "__Host-radar=" + key),
      local(actor),
      actor,
    );
  env.AUTH_LIMIT = { limit: async () => ({ success: true }) };
  assert.equal(await device("first", a), true);
  const first = a.device;
  assert.equal(await device("second", a), true);
  assert.equal((await run(a, "account")).sessions.length, 2);
  await device("other", b);
  await run(b, "account/revoke", { id: first, confirm: "CONFIRM" }, 404);
  await run(a, "account/revoke", { id: first, confirm: "CONFIRM" });
  assert.equal(await device("first", a), false);
  await run(a, "account/preferences", {
    theme: "dark",
    qualified: false,
    allowProjectAI: true,
    timezone: "Africa/Cairo",
  });
  await run(a, "account/preferences", { role: "super" }, 422);
  await run(a, "account/avatar", { image: "data:image/jpeg;base64,/9j/AAAA" });
  assert.equal((await run(a, "summary")).preferences.theme, "dark");
  assert.equal((await run(b, "account")).avatar, null);
  assert.equal((await run(b, "summary")).preferences.theme, undefined);
  await run({ ...a, fresh: false }, "account/export", undefined, 403);
  await run(
    { ...a, fresh: false },
    "account/password",
    { currentPassword: "a", newPassword: crypto.randomUUID() },
    403,
  );
  await run(
    root,
    "account/email-start",
    { email: "change@example.invalid" },
    403,
  );
  await run(b, "account/deletion", { confirm: "CONFIRM" });
  assert.ok((await run(b, "account")).requested);
  assert.equal((await run(a, "account")).requested, null);
  assert.equal((await run(root, "summary")).tenant, false);
  await run(a, "details", {
    onboarded: true,
    work: [{ name: "private" }],
    versions: [{ text: "secret", skills: "Python", active: true }],
  });
  assert.equal((await run(a, "profile")).work[0].name, "private");
  assert.deepEqual(await run(b, "profile"), {});
  const master = await run(a, "cv/revisions", {
    filename: "fixture.txt", text: "Backend Engineer\nBuilt a Python service",
  }, 201);
  const claim = { revision: master.id, start: 18, length: 22, kind: "project" };
  const confirmed = await run(a, "cv/claims", claim, 201);
  assert.equal((await run(a, "cv/claims"))[0].evidence, "Built a Python service");
  const resume = await run(a, "resumes/1", { action:"create", claims:[confirmed.id] }, 201);
  assert.deepEqual((await run(b, "resumes/1")).versions, []);
  await run(b, "resumes/1", {action:"create",claims:[confirmed.id]}, 422);
  await run(b, "resumes/1", {action:"approve",id:resume.id}, 409);
  await run(a, "resumes/1", {action:"approve",id:resume.id});
  assert.equal((await run(a, "resumes/1")).versions[0].facts[0].evidence, "Built a Python service");
  await run(a, "support", {kind:"problem",message:"Synthetic support report"}, 201);
  assert.deepEqual(await run(b, "support"), []);
  assert.equal((await run(a, "support")).length, 1);
  assert.deepEqual(await run(b, "cv/revisions"), []);
  assert.deepEqual(await run(b, "cv/claims"), []);
  await run(b, "cv/claims", claim, 422);
  await run(b, "cv/revoke", { id: confirmed.id }, 404);
  await run(a, "outreach/gmail-draft", {opportunity:1,revision:1,resume:"00000000-0000-4000-8000-000000000001",recipient:"recruiting@example.org",approved:true},403);
  await run(b, "outreach/1", { action: "save", revision: 0, subject: "Fixture", body: "Fixture" }, 409);
  await local(a)`insert into radar_fit(opportunity,revision,fit) select 1,revision,'{"eligibility":"pass","version":4}'::jsonb from radar_control on conflict(tenant,opportunity) do update set revision=excluded.revision,fit=excluded.fit,checked=now()`;
  const draft = await run(a, "outreach/1", { action: "save", revision: 0, subject: "Fixture", body: "Fixture" });
  assert.equal(await run(b, "outreach/1"), null);
  await run(b, "outreach/1", { action: "opened", revision: draft.revision }, 409);
  const opened = await run(a, "outreach/1", { action: "opened", revision: draft.revision });
  assert.ok(opened.opened);
  assert.equal(opened.self_reported_sent, null);
  assert.equal((await run(a, "account/export")).profile.work.length, 1);
  await run(b, "account/review", { name: "private" }, 404);
  env.AI = {
    run: async () => ({
      response: "Add outcome evidence",
      usage: { total_tokens: 24 },
    }),
  };
  const review = await run(a, "account/review", { name: "private" });
  assert.ok(review.summary);
  assert.equal((await run(b, "account/reviews")).length, 0);
  assert.equal((await run(a, "account/reviews")).length, 1);
  assert.equal(
    (await local(b)`select * from profiles where tenant=${a.id}`).length,
    0,
  );
  await assert.rejects(
    async () =>
      await local(
        b,
      )`insert into workspace.items(tenant,kind,body) values(${a.id},'draft','cross')`,
    /row-level security/,
  );
  await run(b, "profile?tenant=" + a.id, null, 403);
  await run(b, "details", { role: "super" }, 403);
  const item = await run(a, "items", { kind: "draft", body: "secret" });
  await run(b, "items?id=" + item.id, null, 404);
  await local(
    a,
  )`insert into workspace.mailboxes(provider,cipher) values('gmail','fixture')`;
  assert.equal((await run(b, "summary")).personal.gmail, false);
  assert.equal((await run(a, "summary")).personal.gmail, true);
  await run(a, "crm", { id: 1, status: "Replied", note: "private" });
  assert.equal((await run(b, "list?view=crm")).length, 0);
  await run(a, "report", {});
  assert.equal((await run(b, "reports")).length, 0);
  await run(a, "tender-note", { id: "123-2026", note: "private" });
  assert.equal((await run(b, "tracked")).length, 0);
  await run(a, "run", {});
  const job = (await run(a, "summary")).queue[0];
  assert.equal(job.state, "complete");
  assert.equal((await run(b, "summary")).queue.length, 0);
  const [pending] = await local(
    a,
  )`insert into radar_queue default values returning id`;
  await run(b, "job", { id: pending.id, state: "cancelled" }, 409);
  assert.equal((await run(a, "summary")).queue[0].state, "queued");
  await manage(a, "users", null, 403);
  await manage({ ...root, fresh: false }, "audit", null, 403);
  const confirm = "CONFIRM";
  await manage(
    root,
    "roles",
    { id: root.id.toUpperCase(), role: "user", confirm },
    403,
  );
  await manage(root, "roles", { id: root.id, role: "user", confirm }, 403);
  await manage(root, "roles", { id: b.id, role: "support", confirm });
  const support = { ...b, role: "support" };
  await manage(support, "users");
  await manage(root, "permissions", {
    id: b.id,
    denied: ["users.read"],
    confirm,
  });
  await manage(
    { ...support, overrides: { denied: ["users.read"] } },
    "users",
    null,
    403,
  );
  await manage(root, "entitlements", {
    id: b.id,
    overrides: { cv: false },
    confirm,
  });
  const [restricted] =
    await db`select overrides from radar_accounts where id=${b.id}`;
  assert.deepEqual(restricted.overrides.denied, ["users.read"]);
  await manage(root, "permissions", { id: b.id, denied: [], confirm });
  await manage(support, "settings", null, 403);
  await manage(
    { ...support, role: "platform" },
    "roles",
    { id: a.id, role: "super", confirm },
    403,
  );
  await manage(root, "settings", { changes: { reports: false }, confirm });
  await manage(root, "settings", { changes: { apiKey: "x" }, confirm }, 422);
  await run(a, "reports", null, 403, policy(await manage(root, "settings"), a));
  for (const route of [
    "overview",
    "sources",
    "jobs",
    "health",
    "security",
    "errors",
    "permissions",
    "users",
  ])
    await manage(root, route);
  assert.ok(
    (await manage(root, "audit")).items.some(
      (x) => x.action === "settings.applied",
    ),
  );
  await assert.rejects(
    async () => await db`delete from radar_events`,
    /permission denied/,
  );
  await manage(root, "users", { id: a.id, disabled: true, confirm });
  assert.equal(await identify(db, user("one"), env, true), null);
  await manage(root, "users", { id: a.id, disabled: false, confirm });
  const oauth = {
    ...env,
    APP_ORIGIN: "https://test",
    GOOGLE_CLIENT_ID: "fixture",
    GOOGLE_CLIENT_SECRET: "fixture",
  };
  const rules = { ...defaults, google: true };
  const start = await connectGoogle(
    req("auth/google", {}),
    db,
    oauth,
    null,
    rules,
    "google",
  );
  const url = new URL((await start.json()).url);
  assert.equal(url.searchParams.get("scope"), "openid email");
  assert.ok(
    url.searchParams.has("nonce") && url.searchParams.has("code_challenge"),
  );
  assert.equal(
    (
      await callback(
        req(
          "auth/callback?state=bad&code=wrong",
          null,
          "GET",
          start.headers.get("set-cookie"),
        ),
        db,
        oauth,
        rules,
        local,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await connectGoogle(
        req("auth/link", {}),
        db,
        oauth,
        { ...b, fresh: false },
        rules,
        "link",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await auth(
        req("auth/reset", {
          email: a.email,
          otp: "123456",
          password: crypto.randomUUID(),
        }),
        env,
        "reset",
        db,
        true,
      )
    ).status,
    200,
  );
  assert.ok(paths.includes("email-otp/reset-password"));
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  const fakeMail = crypto.randomUUID();
  Object.assign(oauth, {
    GITHUB_CLIENT_ID: "github",
    GITHUB_CLIENT_SECRET: "test",
    GMAIL_CLIENT_ID: "mail",
    GMAIL_CLIENT_SECRET: "test",
    MAIL_KEY: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
      "base64",
    ),
  });
  rules.registration = true;
  async function flow(purpose, email, actor, bad = false) {
    const start = await connectGoogle(
      req("auth/" + purpose, {}),
      db,
      oauth,
      actor,
      rules,
      purpose,
    );
    const params = new URL((await start.json()).url).searchParams;
    assert.equal(params.get("scope").includes("gmail"), purpose === "gmail");
    globalThis.fetch = async (url, opt) => {
      if (purpose === "github") {
        assert.equal(url, "https://github.com/login/oauth/access_token");
        assert.equal(params.get("scope"), "read:user");
        assert.equal(
          await calculatePKCECodeChallenge(opt.body.get("code_verifier")),
          params.get("code_challenge"),
        );
        return Response.json({ access_token: fakeMail, scope: "read:user" });
      }
      if (url.includes("certs"))
        return Response.json({ keys: [{ ...jwk, kid: "unit" }] });
      assert.equal(url, "https://oauth2.googleapis.com/token");
      assert.equal(opt.redirect, "manual");
      assert.equal(
        opt.body.get("redirect_uri"),
        "https://test/api/auth/callback",
      );
      assert.equal(opt.body.get("redirect_uri"), params.get("redirect_uri"));
      if (bad === "redirect")
        return new Response(null, {
          status: 307,
          headers: { Location: "https://example.invalid/" },
        });
      if (bad === "provider")
        return Response.json(
          {
            error: "invalid_grant",
            error_description: "secret fixture " + email,
          },
          { status: 400 },
        );
      assert.equal(
        await calculatePKCECodeChallenge(opt.body.get("code_verifier")),
        params.get("code_challenge"),
      );
      const id_token = await new SignJWT({
        nonce: bad === true ? "invalid" : params.get("nonce"),
        email,
        email_verified: bad !== "unverified",
      })
        .setSubject("fixture-" + email)
        .setProtectedHeader({ alg: "RS256", kid: "unit" })
        .setIssuer("https://accounts.google.com")
        .setAudience(bad === "audience" ? "other" : params.get("client_id"))
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);
      return Response.json({
        id_token,
        scope: params.get("scope"),
        refresh_token: fakeMail,
      });
    };
    const request = req(
      "auth/callback?code=test&state=" + params.get("state"),
      null,
      "GET",
      start.headers.get("set-cookie"),
    );
    const complete = () =>
      callback(request, db, oauth, rules, (id) => scoped(db, id));
    if (["provider", "redirect", "audience"].includes(bad)) {
      const result = await googleCallback(request, db, oauth, rules, (id) =>
        scoped(db, id),
      );
      const ref = result.headers.get("X-Request-ID");
      assert.ok(ref);
      assert.equal(result.headers.get("location"), "/#denied?ref=" + ref);
      assert.equal(result.headers.has("set-cookie"), false);
      const [entry] =
        await db`select action,actor from radar_events where target=${ref}`;
      assert.equal(entry.actor, null);
      assert.equal(
        entry.action,
        "oauth." +
          {
            provider: "token_transport.invalid_grant",
            redirect: "token_transport.token_redirect",
            audience: "id_token.ERR_JWT_CLAIM_VALIDATION_FAILED",
          }[bad],
      );
      return result;
    }
    const result =
      !bad && purpose === "google" && email === "new@example.invalid"
        ? await googleCallback(request, db, oauth, rules, (id) =>
            scoped(db, id),
          )
        : await complete();
    if (!bad && email === "new@example.invalid") {
      assert.ok(result.headers.get("X-Request-ID"));
      assert.equal(result.headers.get("location"), "/#connected");
      assert.ok(
        result.headers
          .getSetCookie()
          .some(
            (v) =>
              v.startsWith("__Host-radar=") &&
              v.includes("HttpOnly; Secure; SameSite=Strict"),
          ),
      );
    }
    assert.equal((await complete()).status, 400);
    return result;
  }
  for (const reason of ["redirect", "provider", "audience"])
    await flow("google", a.email, null, reason);
  assert.equal((await flow("google", a.email, null, "unverified")).status, 401);
  assert.equal((await flow("google", env.OWNER_EMAIL, null)).status, 403);
  assert.equal((await flow("google", a.email, null, true)).status, 401);
  assert.equal((await flow("google", a.email, null)).status, 403);
  assert.equal((await flow("link", b.email, a)).status, 403);
  assert.equal((await flow("link", a.email, a)).status, 303);
  for (const email of [a.email, "new@example.invalid"]) {
    const result = await flow("google", email, null);
    assert.equal(result.status, 303);
    const cookie = result.headers
      .getSetCookie()
      .find((v) => v.startsWith("__Host-radar="))
      .split(";")[0];
    const session = req("summary", null, "GET", cookie);
    const identity = await principal(session, db, oauth, true);
    if (email === a.email) assert.equal(identity.id, a.id);
    else {
      assert.notEqual(identity.id, a.id);
      await init(local(identity));
      assert.deepEqual(await run(identity, "profile"), {});
    }
    await auth(session, env, "logout", db, true);
    assert.equal(await principal(session, db, oauth, true), null);
  }
  assert.equal((await flow("gmail", b.email, b)).status, 303);
  const [box] = await local(b)`select cipher from workspace.mailboxes`;
  assert.ok(!box.cipher.includes(fakeMail));
  globalThis.fetch = async (url, opts) => {
    assert.equal(url, "https://oauth2.googleapis.com/revoke");
    assert.equal(opts.redirect, "manual");
    assert.equal(opts.body.get("token"), fakeMail);
    return Response.json({});
  };
  await connectGoogle(
    req("auth/disconnect", {}),
    local(b),
    oauth,
    b,
    rules,
    "disconnect",
  );
  assert.equal((await run(b, "summary")).personal.gmail, false);
  assert.equal((await run(a, "summary")).personal.gmail, true);
  console.log(
    "Signed fixture OIDC, linking, account creation, logout, replay, nonce, Gmail vault and revocation passed",
  );
  assert.equal((await flow("github", b.email, b)).status, 303);
  assert.ok((await run(b, "account")).github);
  assert.ok(!(await run(a, "account")).github);
  globalThis.fetch = async (url, opt) => {
    assert.ok(url.endsWith("/github/grant"));
    assert.equal(opt.method, "DELETE");
    assert.equal(JSON.parse(opt.body).access_token, fakeMail);
    return new Response(null, { status: 204 });
  };
  assert.equal(
    (
      await connectGoogle(
        req("auth/github-disconnect", {}),
        local(b),
        oauth,
        b,
        rules,
        "github-disconnect",
      )
    ).status,
    200,
  );
  assert.ok(!(await run(b, "account")).github);
  console.log(
    "GitHub PKCE, isolation and encrypted grant revocation fixture passed",
  );
  if (process.env.RADAR_BROWSER === "1") {
    const { browserAccount } = await import("./account-browser.mjs");
    await browserAccount(async (path, body) => {
      const pending = [];
      const response = await api(
        req(path, body),
        local(a),
        env,
        { waitUntil: (p) => pending.push(p) },
        a,
        defaults,
      );
      await Promise.all(pending);
      return response;
    });
    assert.equal((await run(a, "profile")).fullName, "Local Tester");
    assert.equal((await run(a, "profile")).work.at(-1).name, "Delta II");
    assert.equal((await run(a, "account")).preferences.startups, false);
  }
  const [g] =
    await db`select *,true as fresh from radar_accounts where email='new@example.invalid'`;
  const setup = { newPassword: crypto.randomUUID() };
  globalThis.fetch = async () =>
    Response.json({
      user: { id: "newmail", email: g.email, emailVerified: true },
    });
  await run(g, "account/setup-start", setup);
  await run(g, "account/setup-finish", { ...setup, otp: "123456" });
  const [updated] =
    await db`select subject,google from radar_accounts where id=${g.id}`;
  assert.equal(updated.subject, "neon:newmail");
  assert.equal(updated.google, g.google);
  const change = { email: "changed@example.invalid", otp: "123456" };
  await run(b, "account/email-start", { email: a.email }, 409);
  await run(b, "account/email-start", { email: env.OWNER_EMAIL }, 403);
  globalThis.fetch = async () =>
    Response.json({ user: { ...user("wrong"), email: change.email } });
  await run({ ...b, google: null }, "account/email-finish", change, 403);
  assert.equal(
    (await db`select email from radar_accounts where id=${b.id}`)[0].email,
    b.email,
  );
  globalThis.fetch = async () =>
    Response.json({
      user: { ...user("two"), email: change.email, emailVerified: false },
    });
  await run({ ...b, google: null }, "account/email-finish", change, 403);
  globalThis.fetch = async () =>
    Response.json({ user: { ...user("two"), email: change.email } });
  await db`update radar_accounts set google=null where id=${b.id}`;
  await run({ ...b, google: null }, "account/email-finish", change);
  assert.equal(
    (await db`select email from radar_accounts where id=${b.id}`)[0].email,
    change.email,
  );
  globalThis.fetch = async () => Response.json({}, { status: 400 });
  const passwords = {
    currentPassword: crypto.randomUUID(),
    newPassword: crypto.randomUUID(),
  };
  await run(a, "account/password", passwords, 422);
  globalThis.fetch = async (url, opt) => {
    assert.ok(url.endsWith("/change-password"));
    assert.equal(JSON.parse(opt.body).revokeOtherSessions, true);
    return Response.json({});
  };
  await run(a, "account/password", passwords);
  assert.equal((await run(a, "account")).sessions.length, 0);
  console.log(
    "Provider fixtures verified password rejection, session revocation, email conflicts, verification and subject binding",
  );
  globalThis.fetch = old;
  console.log(
    "SaaS isolation, managed auth doubles, OAuth state, admin permissions and audit passed",
  );
}
