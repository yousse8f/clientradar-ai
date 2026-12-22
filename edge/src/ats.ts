import { z } from "zod";
import { sourceJson } from "./network.ts";

export const sourceKinds = [
  "greenhouse",
  "lever",
  "lever-eu",
  "ashby",
  "smartrecruiters",
  "workable",
] as const;
type Kind = (typeof sourceKinds)[number];
type Job = {
  id: string;
  title: string;
  url: string;
  location: string;
  published: string | null;
  body?: string;
  checkedVersion?: string;
};
const id = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
const time = (value?: string | number) => {
  if (value === undefined || value === null || value === "") return null;
  const n = new Date(value).valueOf();
  return Number.isFinite(n) && n > 0 && n <= Date.now()
    ? new Date(n).toISOString()
    : null;
};
const greenhouse = z.object({
  jobs: z
    .array(
      z.object({
        id: z.int().positive(),
        title: z.string().min(1),
        absolute_url: z.string(),
        location: z.object({ name: z.string() }).nullish(),
        first_published: z.string().nullish(),
        updated_at: z.string().nullish(),
      }),
    )
    .max(2500),
});
const lever = z
  .array(
    z.object({
      id,
      title: z.string().optional(),
      text: z.string().min(1),
      hostedUrl: z.string(),
      descriptionPlain: z.string(),
      workplaceType: z.string().optional(),
      createdAt: z.number().optional(),
      categories: z
        .object({
          location: z.string().nullish(),
          commitment: z.string().nullish(),
        })
        .optional(),
    }),
  )
  .max(250);
const ashby = z.object({
  jobs: z
    .array(
      z.object({
        title: z.string().min(1),
        jobUrl: z.string(),
        descriptionPlain: z.string().nullable(),
        location: z.string().nullish(),
        publishedAt: z.string().nullish(),
        isListed: z.boolean().optional(),
        employmentType: z.string().nullish(),
        workplaceType: z.string().nullish(),
      }),
    )
    .max(250),
});
const smart = z.object({
  totalFound: z.int().nonnegative(),
  content: z
    .array(
      z.object({
        id,
        name: z.string().min(1),
        releasedDate: z.string(),
        location: z.object({
          city: z.string().nullish(),
          country: z.string().nullish(),
          remote: z.boolean().optional(),
        }),
      }),
    )
    .max(100),
});
const workable = z.object({
  jobs:z.array(z.object({
    shortcode:id,title:z.string().min(1),shortlink:z.string(),
    city:z.string().nullish(),country:z.string().nullish(),
    telecommuting:z.boolean().nullish(),published_on:z.string().nullish(),
    description:z.string().nullish(),
  })).max(200),
});
const trusted: Record<Kind, string[]> = {
  greenhouse: [
    "boards.greenhouse.io",
    "job-boards.greenhouse.io",
    "job-boards.eu.greenhouse.io",
  ],
  lever: ["jobs.lever.co"],
  "lever-eu": ["jobs.eu.lever.co"],
  ashby: ["jobs.ashbyhq.com"],
  smartrecruiters: ["jobs.smartrecruiters.com"],
  workable: ["apply.workable.com"],
};
function postingUrl(raw: string, kind: Kind, board: string, jobId: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !trusted[kind].includes(url.hostname) ||
    (kind==="workable" ? url.pathname.replace(/\/$/,"")!=="/j/"+jobId
      : url.pathname.split("/")[1]?.toLowerCase() !== board.toLowerCase())
  )
    return null;
  url.search = "";
  url.hash = "";
  return url.href;
}
function location(value?: string | null, type?: string | null) {
  // Remote does not imply worldwide work eligibility.
  return [value, type === "remote" || type === "Remote" ? "Remote" : null]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 160);
}
export async function listBoard(
  kind: Kind,
  rawBoard: string,
): Promise<{ jobs: Job[]; complete: boolean }> {
  const board = id.parse(rawBoard);
  let jobs: Job[];
  let complete = true;
  switch (kind) {
    case "greenhouse": {
      const payload = greenhouse.parse(
        await sourceJson(
          "https://boards-api.greenhouse.io/v1/boards/" + board + "/jobs",
          {},
        ),
      );
      jobs = payload.jobs.map((row) => ({
        id: String(row.id),
        title: row.title,
        url: row.absolute_url,
        location: location(row.location?.name),
        published: time(row.first_published ?? undefined),
        checkedVersion: row.updated_at ?? undefined,
      }));
      break;
    }
    case "lever":
    case "lever-eu": {
      const provider = kind === "lever" ? "api.lever.co" : "api.eu.lever.co";
      const payload = lever.parse(
        await sourceJson(
          "https://" +
            provider +
            "/v0/postings/" +
            board +
            "?mode=json&limit=100",
          {},
        ),
      );
      complete = payload.length < 100;
      jobs = payload.map((row) => ({
        id: row.id,
        title: row.text,
        url: row.hostedUrl,
        body: row.descriptionPlain,
        location: location(row.categories?.location, row.workplaceType),
        published: null,
      }));
      break;
    }
    case "ashby": {
      const payload = ashby.parse(
        await sourceJson(
          "https://api.ashbyhq.com/posting-api/job-board/" + board,
          {},
        ),
      );
      jobs = payload.jobs
        .filter((row) => row.isListed === true)
        .map((row) => ({
          id:
            new URL(row.jobUrl).pathname.split("/").filter(Boolean).at(-1) ||
            "",
          title: row.title,
          url: row.jobUrl,
          body: row.descriptionPlain ?? undefined,
          location: location(row.location, row.workplaceType),
          published: time(row.publishedAt ?? undefined),
        }));
      break;
    }
    case "smartrecruiters": {
      const payload = smart.parse(
        await sourceJson(
          "https://api.smartrecruiters.com/v1/companies/" +
            board +
            "/postings?limit=100",
          {},
        ),
      );
      complete = payload.content.length === payload.totalFound;
      jobs = payload.content.map((row) => ({
        id: row.id,
        title: row.name,
        url: "https://jobs.smartrecruiters.com/" + board + "/" + row.id,
        location: location(
          [row.location.city, row.location.country].filter(Boolean).join(", "),
          row.location.remote ? "remote" : null,
        ),
        published: time(row.releasedDate),
      }));
      break;
    }
    case "workable":{
      // Workable's documented public accounts endpoint redirects to this exact widget host.
      const payload=workable.parse(await sourceJson("https://apply.workable.com/api/v1/widget/accounts/"+board+"?details=true",{}));
      jobs=payload.jobs.map(row=>({
        id:row.shortcode,title:row.title,url:row.shortlink,body:row.description??undefined,
        location:location([row.city,row.country].filter(Boolean).join(", "),row.telecommuting?"remote":null),
        published:time(row.published_on??undefined),
      }));
      complete=jobs.length<200;
      break;
    }
  }
  const sanitized = new Map<string, Job>();
  for (const row of jobs) {
    const url = postingUrl(row.url, kind, board,row.id);
    if (!url || !id.safeParse(row.id).success) {
      complete = false;
      continue;
    }
    sanitized.set(row.id, {
      ...row,
      url,
      title: row.title.trim().slice(0, 250),
    });
  }
  return { jobs: [...sanitized.values()], complete };
}

export async function jobBody(kind: Kind, board: string, job: Job) {
  if (job.body !== undefined) return job.body;
  if (kind === "greenhouse") {
    const data = z
      .object({ id: z.int(), content: z.string() })
      .parse(
        await sourceJson(
          "https://boards-api.greenhouse.io/v1/boards/" +
            id.parse(board) +
            "/jobs/" +
            id.parse(job.id),
          {},
        ),
      );
    if (String(data.id) !== job.id) throw Error("posting id mismatch");
    return data.content;
  }
  if (kind === "smartrecruiters") {
    const data = z
      .object({
        id: z.string(),
        jobAd: z.object({
          sections: z.record(
            z.string(),
            z.object({ text: z.string().optional() }),
          ),
        }),
      })
      .parse(
        await sourceJson(
          "https://api.smartrecruiters.com/v1/companies/" +
            id.parse(board) +
            "/postings/" +
            id.parse(job.id),
          {},
        ),
      );
    if (data.id !== job.id) throw Error("posting id mismatch");
    return Object.values(data.jobAd.sections)
      .map((section) => section.text || "")
      .join("\n");
  }
  throw Error("description unavailable");
}
