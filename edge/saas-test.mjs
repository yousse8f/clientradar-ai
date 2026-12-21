import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { admin } from "./src/admin.ts";
import { api } from "./src/index.ts";
import { scoped, init, defaults, policy } from "./src/platform.ts";
import { principal, auth, identify } from "./src/auth.ts";
import { connectGoogle, callback } from "./src/google.ts";
export async function acceptance(client, env) {
  const migration = readFileSync(new URL("saas.sql", import.meta.url), "utf8");
  await client.query("reset role");
  await client.query(migration);
  await client.query(migration);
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
  assert.equal((await run(root, "summary")).tenant, false);
  await run(a, "details", {
    onboarded: true,
    work: [{ name: "private" }],
    versions: [{ text: "secret", skills: "Python", active: true }],
  });
  assert.equal((await run(a, "profile")).work[0].name, "private");
  assert.deepEqual(await run(b, "profile"), {});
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
  await manage(root, "roles", { id: root.id, role: "user", confirm }, 403);
  await manage(root, "roles", { id: b.id, role: "support", confirm });
  const support = { ...b, role: "support" };
  await manage(support, "users");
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
  globalThis.fetch = old;
  console.log(
    "SaaS isolation, managed auth doubles, OAuth state, admin permissions and audit passed",
  );
}
