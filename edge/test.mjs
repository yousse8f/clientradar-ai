import { acceptance } from "./saas-test.mjs";
import { supportedScope } from "./src/tenders.ts";
assert.equal(
  supportedScope("infrastructure", "We would like developers"),
  "unknown",
);
assert.equal(
  supportedScope("development", "We would like developers"),
  "development",
);
import assert from "node:assert/strict";
import { match } from "./src/match.ts";
import { schedule } from "./src/scheduler.ts";
import { SourceError, retryDelay } from "./src/network.ts";
import { recruitmentChannel } from "./src/contacts.ts";
import { validate, discover, enqueue, qualify } from "./src/jobs.ts";
import worker, { api, research } from "./src/index.ts";
import pg from "pg";
import { readFileSync } from "node:fs";
import { owner, auth } from "./src/auth.ts";
assert.equal(
  research([
    {
      name: "A+B",
      publication: {
        body: "Here A+B is a software services company.",
        url: "https://example.invalid",
      },
    },
  ])[0].description,
  "A+B is a software services company.",
);
assert(
  !research([
    {
      name: "Demo",
      publication: { body: "Other is a software services company." },
    },
  ])[0].description,
);
const fixture = {
  OWNER_EMAIL: "owner@example.invalid",
  OWNER_ID: "a",
  AUTH_URL: "https://example.invalid",
};
const before = globalThis.fetch;
const project = {
  work: [
    {
      name: "project",
      responsibilities: "Python",
      technologies: "Python",
      evidence: "work sample",
    },
  ],
};
assert.deepEqual(recruitmentChannel("Questions? Email recruiting@example.org.", "example.org"), {
  address:"recruiting@example.org",role:"Recruiting",evidence:"Questions? Email recruiting@example.org.",
});
assert.equal(recruitmentChannel("Do not email careers@example.org", "example.org"), null);
assert.equal(recruitmentChannel("Email talent@other.org", "example.org"), null);
assert.equal(match("Backend Engineer","Worldwide","Python required.","job",{
  title:"Backend Engineer", claims:[{id:"fixture",kind:"responsibility",evidence:"Built a Python service"}],
}).eligibility,"pass");
assert.equal(
  match(
    "Backend Engineer",
    "US",
    "Customers worldwide. Python required",
    "job",
    project,
  ).decision,
  "Review",
);
assert.equal(
  match(
    "Senior Backend Engineer",
    "Worldwide",
    "Python required",
    "job",
    project,
  ).decision,
  "Review",
);
assert.equal(
  match(
    "Backend Engineer",
    "Worldwide",
    "Python and COBOL mandatory",
    "job",
    project,
  ).decision,
  "Review",
);
let user = { id: "a", email: fixture.OWNER_EMAIL, emailVerified: true };
globalThis.fetch = async () =>
  Response.json(
    { user },
    {
      headers: {
        "set-cookie": "__Secure-neon-auth.session_token=fixture; HttpOnly",
      },
    },
  );
const login = await auth(
  new Request("https://test/api/auth/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Content-Length": "50" },
    body: JSON.stringify({ email: user.email, otp: "test" }),
  }),
  fixture,
  "verify",
);
const session = login.headers.get("set-cookie");
assert.match(session, /HttpOnly; Secure; SameSite=Strict/);
const request = new Request("https://test/api/summary", {
  headers: { cookie: session.split(";")[0] },
});
assert(await owner(request, fixture));
user.id = "b";
assert(!(await owner(request, fixture)));
user.id = "a";
user.emailVerified = false;
assert(!(await owner(request, fixture)));
globalThis.fetch = before;
const profile = {
  title: "Backend Engineer",
  evidenceConfirmed: true,
  work: [
    {
      name: "Dashboard",
      technologies: "Python, React",
      responsibilities: "Implemented Python backend and React UI",
      evidence: "Source code",
    },
  ],
  versions: [],
};
const fit = (title, body) =>
  match(title, "Remote worldwide", body, "job", profile);
assert.equal(
  fit(
    "Canonical Ubuntu Linux Kernel Engineer",
    "Cloud Linux Integration required",
  ).score,
  0,
);
assert.equal(
  fit("Backend Engineer", "Python and Rust required").decision,
  "Review",
);
assert.equal(fit("Backend Engineer", "Python required").decision, "Candidate");
for (const wording of [
  "Must know Python and avionics for finance.",
  "Python required. Rust required, C++ preferred.",
  "Python required. US citizens exclusively.",
  "Python required. Swedish fluency.",
]) assert.equal(fit("Backend Engineer", wording).eligibility, "unknown");
const dated = match("Backend Engineer", "Worldwide",
  "Python required. 1 year of experience. React preferred.", "job", {
    ...profile, employment: "employment", remote: "yes",
    work: [{...profile.work[0], started: "2020-01", ended: "2021-01"}],
  });
assert.deepEqual(dated.points, { core: 50, experience: 20, preferred: 15, preferences: 10, industry: 0 });
assert.equal(dated.eligibility, "pass");
assert.equal(retryDelay(new SourceError(new Response(null, {
  status: 429, headers: { "Retry-After": "300" },
})), 2, () => 0.5), 315);
assert.equal(match("Backend Engineer","Worldwide","Python required.","job",{...profile,evidenceConfirmed:false}).score,0);
assert.equal(
  fit("Freelance Backend Engineer", "Python required").kind,
  "contract",
);
assert.equal(
  fit("Backend Engineer", "Python required. US residents only").decision,
  "Review",
);
assert.throws(() => validate({ decision: "support", index: 9 }, ["real"]));
assert.equal(
  (await worker.fetch(new Request("https://site/api/list"), {}, {})).status,
  401,
);
assert.equal(
  (
    await worker.fetch(
      new Request("https://site/api/run", { method: "POST" }),
      {},
      {},
    )
  ).status,
  403,
);
console.log("Matching, evidence and access assertions passed");
if (!process.env.TEST_DATABASE_URL) process.exit();
const url = new URL(process.env.TEST_DATABASE_URL.replace("+psycopg", ""));
assert.equal(url.hostname, "127.0.0.1");
const client = new pg.Client({ connectionString: url.href });
await client.connect();
const db = async (parts, ...values) =>
  (
    await client.query(
      parts.reduce((q, s, i) => q + (i ? "$" + i : "") + s, ""),
      values,
    )
  ).rows;
const tasks = [];
async function run(route, data, status = 200) {
  const body = JSON.stringify(data);
  const r = await api(
    new Request(
      "https://test/api/" + route,
      body
        ? {
            method: "POST",
            body,
            headers: {
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(body),
            },
          }
        : {},
    ),
    db,
    {},
    {
      waitUntil(p) {
        tasks.push(p);
      },
    },
  );
  assert.equal(r.status, status, route);
  await Promise.all(tasks);
  return r.json();
}
try {
  const migration = readFileSync(
    new URL("migrate.sql", import.meta.url),
    "utf8",
  );
  await client.query(migration);
  await client.query(migration);
  await client.query("create role radar_v3");
  await client.query(
    readFileSync(new URL("grants.sql", import.meta.url), "utf8"),
  );
  await client.query("set role radar_v3");
  await client.query("reset role");
  await client.query("create table public.radar_ai_budget(day date primary key,reserved integer not null check(reserved between 1 and 12)); grant select,insert,update on public.radar_ai_budget to radar_v3");
  await client.query("create table public.job_channels(opportunity int primary key references opportunities(id),address text not null,role text not null,source text not null,checked timestamptz not null default now()); grant select,insert,update on public.job_channels to radar_v3");
  await client.query(readFileSync(new URL("intelligence.sql",import.meta.url),"utf8"));
  await client.query("set role radar_v3");
  await run("details", profile);
  assert.deepEqual(await run("profile"), profile);
  await client.query("reset role");
  await client.query(
    "insert into companies(name,domain) values ('Test','example.org'); insert into sources(company,kind,enabled,board) values(1,'greenhouse',1,'test'); insert into opportunities(company,title,category,status,seen,listed) values(1,'Backend Engineer','job','New',now(),1)",
  );
  await client.query("set role radar_v3");
  await run("crm", {
    id: 1,
    status: "Reviewing",
    note: "Test",
    due: "2027-01-01",
  });
  await run("report", {});
  assert.equal((await run("reports")).length, 1);
  assert.equal((await run("list?view=crm"))[0].note, "Test");
  assert.equal((await run("companies")).length, 1);
  await run("control", { enabled: true, ai: true });
  assert.equal((await run("summary")).system.ai, true);
  await enqueue(db, true);
  await run("job", { id: 1, state: "paused" });
  await run("job", { id: 1, state: "queued" });
  await client.query(
    "update radar_queue set state='running',lease=now()-interval '1 hour',attempt=1",
  );
  const original = globalThis.fetch;
  globalThis.fetch = async (url) =>
    Response.json(
      url.includes("ted.europa.eu")
        ? {
            notices: [
              {
                "publication-number": "123-2026",
                "buyer-name": { eng: ["Fixture buyer"] },
                "notice-title": { eng: "DevOps services" },
                "description-lot": {
                  eng: ["Cloud infrastructure engineering"],
                },
                "publication-date": "2020-01-01",
                "deadline-receipt-tender-date-lot": ["2099-01-01"],
              },
            ],
          }
        : url.endsWith("/1")
          ? { id: 1, content: "Python required. Remote worldwide. Questions? Email recruiting@example.org." }
          : {
              jobs: [
                {
                  id: 1,
                  title: "Backend Engineer",
                  absolute_url: "https://boards.greenhouse.io/test/jobs/1",
                  location: { name: "Remote worldwide" },
                },
              ],
            },
    );
  await discover(db);
  await discover(db);
  assert.equal((await run("tenders")).length, 1);
  globalThis.fetch = original;
  assert.equal((await run("summary")).queue[0].state, "complete");
  assert.equal((await run("summary")).queue[0].result.added, 1);
  assert.equal((await db`select address from job_channels`)[0].address,"recruiting@example.org");
  assert.equal((await db`select count(*)::int n from source_health where successes=1`)[0].n,2);
  await run("tender-note", {
    id: "123-2026",
    note: "Review",
    due: "2098-12-30",
  });
  assert.equal((await run("tracked"))[0].note, "Review");
  let calls = 0;
  const env = {
    AI: {
      run: async () => {
        calls++;
        return {
          response: { decision: "infrastructure", index: 0 },
          usage: { total_tokens: 10 },
        };
      },
    },
  };
  await qualify(db, env);
  assert.equal((await run("tracked"))[0].analysis.scope, "infrastructure");
  await qualify(db, env);
  assert.equal(calls, 1);
  await run("batch", {});
  await run("prospects");
  assert.equal((await run("list?view=jobs&state=Candidate")).length, 1);
  await client.query("reset role");
  await acceptance(client, fixture);
  await client.query("reset role");
  await client.query("insert into users(name) values('second')");
  await run("summary", undefined, 403);
  await client.query("update radar_accounts set disabled=true where legacy");
  await client.query("update radar_control set heartbeat=null");
  await client.query("delete from radar_queue");
  await client.query(`insert into radar_settings(key,value)
    values('platform',jsonb_build_object('hours',jsonb_build_array(extract(hour from now() at time zone 'UTC')::int),'discoveryLimit',24))
    on conflict(key) do update set value=excluded.value`);
  let publicReads = 0;
  const live = globalThis.fetch;
  globalThis.fetch = async (url) => {
    publicReads++;
    return Response.json(String(url).includes("ted.europa.eu") ? { notices: [] } : { jobs: [] });
  };
  try {
    await client.query("set role radar_v3");
    await schedule(db, {}, "0 * * * *");
  } finally {
    globalThis.fetch = live;
    await client.query("reset role");
  }
  assert.ok(publicReads > 0, "shared intake survives a disabled legacy profile and extra legacy user row");
  console.log(
    "Migration replay, profile, CRM, reports, queue recovery, isolation passed",
  );
} finally {
  await client.end();
}
