const stack = [
  "C",
  "Python",
  "Django",
  "FastAPI",
  "Flask",
  "JavaScript",
  "TypeScript",
  "React",
  "Next.js",
  "Vue",
  "Angular",
  "Node.js",
  "PHP",
  "Laravel",
  "Java",
  "Spring",
  "Go",
  "Rust",
  "Ruby",
  "Rails",
  "C++",
  "C#",
  ".NET",
  "Kotlin",
  "Swift",
  "Flutter",
  "React Native",
  "Android",
  "iOS",
  "Docker",
  "Kubernetes",
  "Terraform",
  "AWS",
  "GCP",
  "Azure",
  "PostgreSQL",
  "MongoDB",
  "Redis",
  "GraphQL",
  "REST",
  "OpenAI",
  "LLM",
  "n8n",
  "Zapier",
  "CI/CD",
  "Ansible",
  "Kafka",
  "Scala",
  "Elixir",
  "Snowflake",
  "Spark",
  "Jenkins",
  "Salesforce",
  "SAP",
  "Drupal",
  "COBOL",
  "Oracle",
  "Bash",
  "PowerShell",
  "Helm",
  "Puppet",
  "Symfony",
  "WordPress",
];
export function skills(text: string) {
  const words = text
    .toLowerCase()
    .replace(/\bnode(?:js)?\b(?!\.js)/g, "node.js")
    .replace(/\bgolang\b/g, "go")
    .replace(/\bpostgres\b/g, "postgresql");
  return stack.filter(
    (k) =>
      (k !== "C" || /\bC(?![+#])\b/.test(text)) &&
      new RegExp(
        "(^|[^a-z0-9])" +
          k.toLowerCase().replace(/[.+]/g, "\\$&") +
          "(?![a-z0-9])",
      ).test(words) &&
      (k !== "Go" || /\b(?:Go|golang)\b/.test(text)),
  );
}
export function target(title: string) {
  return (
    /\b(full[ -]?stack|back[ -]?end|front[ -]?end|react (?:engineer|developer)|mobile|android|ios|devops|cloud infrastructure|platform engineer|site reliability|api|automation|saas|ai integration|applied ai|integrations?|software engineer|software developer)\b/i.test(
      title,
    ) &&
    !/\b(kernel|firmware|embedded|hardware|sales|recruiter|account executive|marketing|support|manager|director|intern|qa|test engineer|solutions consultant)\b/i.test(
      title,
    )
  );
}
import { workbookGates } from "./eligibility.ts";
export const matchingVersion = 4;
type Eligibility = "pass" | "fail" | "unknown";
type Work = {
  name?: string;
  responsibilities?: string;
  evidence?: string;
  technologies?: string;
  industry?: string;
  started?: string;
  ended?: string;
};
type Profile = {
  evidenceConfirmed?: boolean;
  title?: string;
  employment?: string;
  remote?: string;
  languages?: string;
  work?: Work[];
  claims?: ConfirmedClaim[];
};

export type ConfirmedClaim = { id: string; kind: string; evidence: string };

export function claimsForMatching(claims: ConfirmedClaim[]): Work[] {
  return claims
    .filter((claim) =>
      [
        "skill",
        "employment",
        "freelance",
        "project",
        "responsibility",
        "achievement",
      ].includes(claim.kind),
    )
    .map((claim) => {
      const range = claim.evidence.match(
        /\b(\d{4}-\d{2})\s*(?:–|—|to| - )\s*(\d{4}-\d{2}|present|current)\b/i,
      );
      return {
        name: claim.evidence.slice(0, 160),
        responsibilities: claim.evidence,
        evidence: claim.id,
        started: range?.[1],
        ended: range?.[2] && /^\d/.test(range[2]) ? range[2] : undefined,
      };
    });
}

function months(project: Work[]) {
  const covered = new Set<number>();
  const now = new Date();
  const current = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const parse = (value?: string) =>
    value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
      ? Number(value.slice(0, 4)) * 12 + Number(value.slice(5)) - 1
      : NaN;
  for (const { started, ended } of project) {
    const start = parse(started),
      end = ended ? parse(ended) : current;
    if (start < current - 720 || end > current) continue;
    for (let month = start; month <= end; month++) covered.add(month);
  }
  return covered.size;
}

function proven(project: Work) {
  // A technology tag alone does not demonstrate its use.
  return skills(
    (project.responsibilities || "")
      .split(/[\n.;]/)
      .filter(
        (line) =>
          !/\b(no|not|never|without|learning|plan(?:ned)? to|familiar with)\b/i.test(
            line,
          ),
      )
      .join(" "),
  );
}

export function match(
  title: string,
  location: string,
  body: string,
  category: string,
  profile: Profile,
) {
  const text = title + " " + body;
  const kind =
    category === "job"
      ? /\b(contract(?:or)?|freelance)\b/i.test(text)
        ? "contract"
        : "employment"
      : category;
  const required = new Set<string>();
  const preferred = new Set<string>();
  const reasons = new Set<string>();
  let eligibility: Eligibility = "pass";
  function check(state: Eligibility, reason: string) {
    if (state === "pass") return;
    if (eligibility !== "fail") eligibility = state;
    reasons.add(reason);
  }

  const verifiedClaims = claimsForMatching(profile.claims || []);
  const documentedWork = (profile.work || []).filter(
    (item) => item?.responsibilities?.trim() && item.evidence?.trim(),
  );
  const confirmed =
    !!profile.title?.trim() &&
    (profile.evidenceConfirmed === true ||
      verifiedClaims.some((claim) => proven(claim).length));
  const work = [
    ...(profile.evidenceConfirmed === true ? documentedWork : []),
    ...verifiedClaims,
  ];
  const demonstrated = new Set(confirmed ? work.flatMap(proven) : []);
  const gates = workbookGates(location,body,profile.claims || []);
  const years = [
    ...body.matchAll(
      /\b(\d{1,2})\+?\s+years?\s+(?:of\s+)?(?:relevant\s+)?experience\b/gi,
    ),
  ].reduce((max, [, n]) => Math.max(max, Number(n)), 0);

  for (const clause of body
    .split(/[\n;!?]|\.\s+/)
    .map((value) => value.trim())) {
    if (!clause || gates.recognized.has(clause)) continue;
    const wants = /\b(preferred|optional|bonus|nice to have)\b/i.test(clause);
    const needs =
      /\b(must|required|mandatory|essential|minimum|at least|proficien\w*|experience (?:with|in)|strong knowledge|expertise|qualifications?)\b/i.test(
        clause,
      );
    const names = skills(clause);
    if (wants) {
      for (const name of names) preferred.add(name);
      if (needs) check("unknown", "Check other requirements");
      continue;
    }
    if (!needs) continue;
    for (const name of names) required.add(name);
    let remainder = clause;
    for (const name of names)
      remainder = remainder.replace(
        new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
        "",
      );
    remainder = remainder
      .replace(
        /\b(\d{1,2}\+?\s+years?\s+(?:of\s+)?(?:relevant\s+)?experience|must|know|be|have|required|mandatory|essential|minimum|at least|with|in|of|using|and|a|the|experience|proficiency|strong knowledge|expertise|is|are)\b/gi,
        "",
      )
      .replace(/[\s,.:+]/g, "");
    if (remainder || (!names.length && !years))
      check("unknown", "Check other requirements");
  }

  const have = [...required].filter((skill) => demonstrated.has(skill));
  const missing = [...required].filter((skill) => !demonstrated.has(skill));
  const projects = work.filter((project) =>
    proven(project).some((skill) => have.includes(skill)),
  );
  const relevantMonths = months(projects);
  if (!confirmed || !demonstrated.size)
    check("unknown", "Confirm professional evidence");
  if (!required.size) check("unknown", "Requirements unknown");
  if (missing.length) check("unknown", "Missing evidence");
  if (
    (!gates.limitedLocation && !/\b(worldwide|globally remote|anywhere in the world|remote anywhere)\b/i.test(
      location,
    )) ||
    /\b(only|exclusively|citizens?\w*|residen\w*|visa|sponsor\w*|eligible|eligibility|authorization|right to work|based in|hybrid|on.site|timezone|time zone)\b/i.test(
      location + " " + gates.residual,
    ) ||
    (!gates.limitedLocation && /\b(US|USA|UK|EU|EMEA|APAC|Canada|Australia|New Zealand|United States|United Kingdom)\b/i.test(
      location,
    )) || (gates.workCountries.size>0 && !gates.workPass)
  )
    check("unknown", "Check eligibility");
  if (
    /\b(fluen\w*|native speaker|language proficiency|language skills|bilingual)\b/i.test(
      gates.residual,
    ) || (gates.requiredLanguage.size>0 && !gates.languagePass)
  )
    check("unknown", "Check language requirements");
  if (years && relevantMonths < years * 12)
    check("unknown", "Check experience");
  if (/\b\d+\+?\s+years?\b/i.test(body) && !years)
    check("unknown", "Check experience");
  if (/\b(senior|staff|principal|lead|architect)\b/i.test(title) && !years)
    check("unknown", "Check seniority");
  const kinds = (profile.employment || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if ((kinds.length && !kinds.includes(kind)) || profile.remote === "no")
    check("fail", "Work preference");
  if (
    !target(title) ||
    !["employment", "contract", "freelance", "request"].includes(kind)
  )
    check("fail", "Outside focus");

  const ratio = (earned: number, total: number, weight: number) =>
    total ? Math.round(weight * Math.min(earned / total, 1)) : 0;
  const state = eligibility as Eligibility;
  const points = {
    core: ratio(have.length, required.size, 50),
    experience: ratio(relevantMonths, years * 12, 20),
    preferred: ratio(
      [...preferred].filter((skill) => demonstrated.has(skill)).length,
      preferred.size,
      15,
    ),
    preferences:
      confirmed && state !== "fail"
        ? (kinds.includes(kind) ? 5 : 0) +
          (profile.remote === "yes" && /worldwide|global/i.test(location)
            ? 5
            : 0)
        : 0,
    industry:
      confirmed &&
      projects.some(
        (project) =>
          project.industry &&
          project.industry.length > 3 &&
          body.toLowerCase().includes(project.industry.toLowerCase()),
      )
        ? 5
        : 0,
  };
  return {
    version: matchingVersion,
    kind,
    eligibility: state,
    points,
    score:
      !confirmed || state === "fail"
        ? 0
        : Object.values(points).reduce((sum, n) => sum + n, 0),
    have,
    missing,
    projects: projects.map((project) => project.name).filter(Boolean),
    reasons: [...reasons],
    confidence:
      confirmed && state === "pass" && projects.length
        ? "Documented"
        : "Limited",
    decision:
      state === "fail"
        ? "Rejected"
        : state === "unknown"
          ? "Review"
          : "Candidate",
  };
}
