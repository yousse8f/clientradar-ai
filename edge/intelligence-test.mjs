import assert from "node:assert/strict";
import {
  strFromU8,
  unzipSync,
} from "../frontend/node_modules/fflate/esm/index.mjs";
import { match } from "./src/match.ts";
import { listBoard, jobBody } from "./src/ats.ts";
import { sourceDelay } from "./src/source-health.ts";
import { SourceError } from "./src/network.ts";
import { announcedCompany } from "./src/public-hiring.ts";
import { draftMime, resumeAttachment } from "./src/mime.ts";

const claim = (kind, evidence) => ({ id: evidence, kind, evidence });
const profiles = [
  {
    title: "Python backend engineer",
    claims: [
      claim(
        "employment",
        "Built and maintained Python services 2020-01 to 2025-01",
      ),
      claim("eligibility", "Authorized to work in Canada"),
      claim("language", "Fluent in English"),
    ],
  },
  {
    title: "React developer",
    claims: [
      claim(
        "employment",
        "Built production React interfaces 2021-01 to 2025-01",
      ),
      claim("language", "Fluent in French"),
    ],
  },
  {
    title: "Rust developer",
    claims: [claim("project", "Implemented Rust services 2021-01 to 2025-01")],
  },
];
const cases = [
  [
    "Backend engineer",
    "Worldwide",
    "Python required.",
    "job",
    [true, false, false],
  ],
  [
    "Software engineer",
    "Worldwide",
    "React required.",
    "job",
    [false, true, false],
  ],
  [
    "Backend engineer",
    "Worldwide",
    "Rust required.",
    "job",
    [false, false, true],
  ],
  [
    "Backend engineer",
    "Remote Canada",
    "Python required. Must be authorized to work in Canada. Fluent in English.",
    "job",
    [true, false, false],
  ],
  [
    "Backend engineer",
    "Remote Canada",
    "Python required. Candidates living in Canada only.",
    "job",
    [false, false, false],
  ],
  [
    "Backend engineer",
    "Worldwide",
    "Python required. Fluent in French.",
    "job",
    [false, false, false],
  ],
  [
    "Kernel Engineer",
    "Worldwide",
    "C required and kernel debugging mandatory.",
    "job",
    [false, false, false],
  ],
  [
    "Backend engineer",
    "Worldwide",
    "Python required. 8 years of experience required.",
    "job",
    [false, false, false],
  ],
  [
    "React engineer",
    "Worldwide",
    "React required. 2 years of experience required.",
    "job",
    [false, true, false],
  ],
  [
    "Backend engineer",
    "Worldwide",
    "Strong knowledge of Python. AWS preferred.",
    "job",
    [true, false, false],
  ],
  [
    "Backend engineer",
    "Worldwide",
    "Python required. Kafka required, Redis preferred.",
    "job",
    [false, false, false],
  ],
  [
    "Rust engineer",
    "Worldwide",
    "Rust required. Native speaker of Polish.",
    "job",
    [false, false, false],
  ],
];
let tp = 0,
  fp = 0,
  tn = 0,
  fn = 0;
const rankings = [];
for (const [index, profile] of profiles.entries()) {
  const ranking = [];
  for (const [
    place,
    [title, location, body, category, labels],
  ] of cases.entries()) {
    const fit = match(title, location, body, category, profile);
    const selected = fit.eligibility === "pass";
    if (selected !== labels[index])
      console.error(
        "fixture mismatch",
        index,
        place,
        fit.eligibility,
        fit.reasons,
      );
    if (selected && labels[index]) tp++;
    else if (selected) fp++;
    else if (labels[index]) fn++;
    else tn++;
    if (selected) ranking.push([place, fit.score]);
  }
  rankings.push(ranking.sort((a, b) => b[1] - a[1]).map((row) => row[0]));
}
assert.equal(fp, 0);
assert.equal(fn, 0);
assert.notDeepEqual(rankings[0], rankings[1]);
assert.notDeepEqual(rankings[1], rankings[2]);
console.log(
  JSON.stringify({
    profiles: profiles.length,
    postings: cases.length,
    tp,
    fp,
    tn,
    fn,
    rankings,
    precisionAt3:
      rankings.reduce((sum, ranking) => sum + ranking.slice(0, 3).length, 0) /
      (profiles.length * 3),
  }),
);

const fetcher = globalThis.fetch;
try {
  globalThis.fetch = async (url) => {
    const s = String(url);
    if (s.includes("apply.workable.com"))
      return Response.json({jobs:[{
        shortcode:"AB12",title:"Software Engineer",shortlink:"https://apply.workable.com/j/AB12",
        country:"France",city:"Paris",published_on:"2026-12-01",description:"<p>Python required</p>",
      }]});
    if (s.includes("posting-api"))
      return Response.json({
        jobs: [
          {
            title: "Backend Engineer",
            jobUrl: "https://jobs.ashbyhq.com/example/a1",
            descriptionPlain: "Python required",
            isListed: true,
            publishedAt: "2025-02-01",
            location: "Remote",
          },
          {
            title: "Internal",
            jobUrl: "https://jobs.ashbyhq.com/example/a2",
            descriptionPlain: "Internal",
            isListed: false,
          },
          {
            title: "Unsafe URL",
            jobUrl: "https://jobs.ashbyhq.com.evil.test/example/a3",
            descriptionPlain: "Unsafe",
            isListed: true,
          },
        ],
      });
    if (s.includes("lever.co"))
      return Response.json([
        {
          id: "a",
          text: "Backend Engineer",
          hostedUrl: "https://jobs.lever.co/example/a",
          descriptionPlain: "Python required",
          categories: { location: "Toronto" },
        },
      ]);
    if (s.endsWith("/b"))
      return Response.json({
        id: "b",
        jobAd: { sections: { requirements: { text: "Java required" } } },
      });
    return Response.json({
      totalFound: 2,
      content: [
        {
          id: "b",
          name: "Software Engineer",
          releasedDate: "2025-02-01",
          location: { country: "ES" },
        },
      ],
    });
  };
  const ashby = await listBoard("ashby", "example");
  assert.equal(ashby.jobs.length, 1);
  assert.equal(ashby.complete, false);
  assert.equal(
    await jobBody("ashby", "example", ashby.jobs[0]),
    "Python required",
  );
  const lever = await listBoard("lever", "example");
  assert.equal(lever.jobs[0].location, "Toronto");
  const workable = await listBoard("workable", "example");
  assert.equal(workable.jobs[0].location, "Paris, France");
  assert.equal(workable.jobs[0].published, "2026-12-01T00:00:00.000Z");
  assert.equal(await jobBody("workable", "example", workable.jobs[0]), "<p>Python required</p>");
  const smart = await listBoard("smartrecruiters", "example");
  assert.equal(smart.complete, false);
  assert.equal(
    await jobBody("smartrecruiters", "example", smart.jobs[0]),
    "Java required",
  );
} finally {
  globalThis.fetch = fetcher;
}
assert.equal(
  sourceDelay(
    "ted",
    new SourceError(
      new Response("", { status: 429, headers: { "Retry-After": "36000" } }),
    ),
    1,
    () => 0,
  ),
  36000,
);
assert.equal(
  sourceDelay(
    "ted",
    new SourceError(new Response("", { status: 429 })),
    1,
    () => 0,
  ),
  21600,
);
assert.equal(
  announcedCompany(
    '<a href="https://www.example.org/careers">Example</a> | hiring backend engineers',
  )?.domain,
  "example.org",
);
assert.equal(
  announcedCompany(
    '<a href="https://github.com/example">Example</a> | hiring backend engineers',
  ),
  null,
);
assert.equal(announcedCompany('Example engineers<p><a href="https:&#x2F;&#x2F;www.example.org&#x2F;jobs">Careers</a>')?.domain, "example.org");
const signedFacts = ["Built Python & React services.", "قاد مشروعاً"];
const files = unzipSync(resumeAttachment(signedFacts));
assert(strFromU8(files["word/document.xml"]).includes("Python &amp; React"));
const raw = Buffer.from(
  draftMime(
    "careers@example.org",
    "Application",
    "Reviewed draft",
    resumeAttachment(signedFacts),
    "boundary",
  ),
  "base64url",
).toString();
assert(raw.includes('filename="resume.docx"'));
assert(raw.startsWith("To: careers@example.org\r\n"));
console.log(
  "Public provider payloads, source cooldown, announcement filtering and Gmail MIME fixtures passed.",
);
