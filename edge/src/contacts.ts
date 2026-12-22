// Only role mailboxes explicitly printed in the official listing qualify.
const functions: Record<string, string> = {
  recruiting: "Recruiting",
  careers: "Careers",
  recruitment: "Recruitment",
  talent: "Talent acquisition",
  hiring: "Hiring team",
  jobs: "Recruiting",
  humanresources: "Human resources",
};
export function recruitmentChannel(content: string, companyDomain: string) {
  const domain = companyDomain.toLowerCase().replace(/^www\./, "");
  const visible = content
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replace(/<[^>]*>/g, " ");
  for (const hit of visible.matchAll(
    /\b(recruiting|careers|recruitment|talent|hiring|jobs|humanresources)@([a-z0-9.-]+\.[a-z]{2,})\b/gi,
  )) {
    const index = hit.index ?? 0;
    const context = visible.slice(
      Math.max(0, index - 110),
      index + hit[0].length + 110,
    );
    if (
      hit[2].toLowerCase() === domain &&
      /\b(contact|questions?|apply|application|email|reach out)\b/i.test(
        context,
      ) &&
      !/\b(do not|don't|accommodations?|privacy|security|scam|fraud)\b/i.test(
        context,
      )
    )
      return {
        address: hit[0].toLowerCase(),
        role: functions[hit[1].toLowerCase()],
        evidence: context.replace(/\s+/g," ").trim().replace(/\b[^\s@]+@[^\s@]+\b/g,(value)=>value.toLowerCase()===hit[0].toLowerCase()?hit[0]:"[redacted]").slice(0,320),
      };
  }
  return null;
}
