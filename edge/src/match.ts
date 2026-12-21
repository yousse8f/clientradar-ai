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
    /\b(full[ -]?stack|back[ -]?end|mobile|android|ios|devops|cloud infrastructure|platform engineer|site reliability|api|automation|saas|ai integration|applied ai|integrations?|software engineer|software developer)\b/i.test(
      title,
    ) &&
    !/\b(kernel|firmware|embedded|hardware|sales|recruiter|account executive|marketing|support|manager|director|intern|qa|test engineer|solutions consultant)\b/i.test(
      title,
    )
  );
}
export function match(
  title: string,
  location: string,
  body: string,
  category: string,
  p: any,
) {
  const text = title + " " + body;
  const kind =
    category === "job"
      ? /\b(contract(or)?|freelance)\b/i.test(title)
        ? "contract"
        : "employment"
      : category;
  const work = (p.work || []).filter(
    (w: any) => w.responsibilities?.trim() && w.evidence?.trim(),
  );
  const demonstrated = skills(
    work.map((w: any) => w.technologies + " " + w.responsibilities).join(" ") +
      " " +
      (p.versions || [])
        .filter((v: any) => v.active)
        .map((v: any) => v.skills)
        .join(" "),
  );
  const required = skills(
    title +
      " " +
      body
        .split(/[\n;]|\. /)
        .filter(
          (x) =>
            /\b(must|required|mandatory|essential|proficien\w*|experience (?:with|in)|strong knowledge|expertise in)\b/i.test(
              x,
            ) &&
            !/\b(optional|preferred|bonus|nice to have|not required)\b/i.test(
              x,
            ),
        )
        .join(" "),
  );
  const missing = required.filter((s) => !demonstrated.includes(s));
  const have = required.filter((s) => demonstrated.includes(s));
  const projects = work
    .filter((w: any) =>
      skills(w.technologies + " " + w.responsibilities).some((x) =>
        have.includes(x),
      ),
    )
    .map((w: any) => w.name);
  const reasons: string[] = [];
  if (!["employment", "contract", "freelance", "request"].includes(kind))
    reasons.push("Research only");
  if (!body.trim()) reasons.push("Requirements unknown");
  if (
    /\b(staff|principal|lead|architect)\b/i.test(title) &&
    !work.some((w: any) =>
      /\b(led|architected|managed)\b/i.test(w.responsibilities),
    )
  )
    reasons.push("Check leadership");
  if (
    /\b(must|required|mandatory|essential)\b/i.test(body) &&
    body
      .split(/[\n;]|\. /)
      .some(
        (x) =>
          /\b(must|required|mandatory|essential)\b/i.test(x) &&
          !skills(x).length,
      )
  )
    reasons.push("Check other requirements");
  if (!target(title)) reasons.push("Outside focus");
  if (!required.length) reasons.push("Requirements unknown");
  if (missing.length) reasons.push("Missing evidence");
  if (!projects.length) reasons.push("No supporting project");
  if (
    !/\b(worldwide|globally remote|anywhere in the world|remote anywhere)\b/i.test(
      location ||
        body.match(
          /(?:work|remote|hire|hiring).{0,40}(?:worldwide|anywhere in the world)/i,
        )?.[0] ||
        "",
    ) ||
    /\bonly\b|resid|must be based|authorization|hybrid|on.site|remote\s*[-,( ]+(?:US|EU|UK|Canada|EMEA|APAC|Americas)\b/i.test(
      location + " " + body,
    )
  )
    reasons.push("Check eligibility");
  const years = Math.max(
    0,
    ...Array.from(
      text.matchAll(
        /\b(\d{1,2})\+? years?(?: of)?(?: relevant| professional| hands.on| commercial| industry| software| engineering| development)* experience/gi,
      ),
      (m) => Number(m[1]),
    ),
  );
  if (
    /\bsenior\b/i.test(title) &&
    !years &&
    !/\b(senior|staff|lead|principal)\b/i.test(p.title || "")
  )
    reasons.push("Check seniority");
  if (years && (!p.years || p.years < years)) reasons.push("Check experience");
  if (
    (p.employment && !p.employment.split(",").includes(kind)) ||
    p.remote === "no"
  )
    reasons.push("Work preference");
  for (const lang of [
    "English",
    "French",
    "German",
    "Spanish",
    "Arabic",
    "Japanese",
    "Portuguese",
    "Dutch",
    "Italian",
  ])
    if (
      new RegExp(
        "(fluent|native|required|proficient).{0,25}" +
          lang +
          "|" +
          lang +
          ".{0,20}(required|fluency)",
        "i",
      ).test(text) &&
      !p.languages?.toLowerCase().includes(lang.toLowerCase())
    )
      reasons.push(lang);
  const industry = work.some(
    (w: any) =>
      w.industry?.length > 3 &&
      body.toLowerCase().includes(w.industry.toLowerCase()),
  );
  if (!years && /\b\d+\+? years?\b/i.test(text))
    reasons.push("Check experience");
  const score =
    !target(title) || !have.length
      ? 0
      : Math.min(
          missing.length ? 35 : reasons.length ? 55 : 95,
          Math.round((60 * have.length) / required.length) +
            (projects.length ? 25 : 0) +
            (industry ? 10 : 0),
        );
  return {
    kind,
    score,
    have,
    missing,
    projects,
    reasons,
    confidence: required.length && body.length > 200 ? "Documented" : "Limited",
    decision: !target(title)
      ? "Rejected"
      : reasons.length
        ? "Review"
        : "Candidate",
  };
}
