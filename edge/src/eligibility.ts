import type { ConfirmedClaim } from "./match.ts";

const countries = [
  "United States",
  "Canada",
  "United Kingdom",
  "Germany",
  "France",
  "Netherlands",
  "Sweden",
  "Denmark",
  "Norway",
  "Finland",
  "Switzerland",
  "Ireland",
  "Spain",
  "Portugal",
  "Poland",
  "Australia",
  "New Zealand",
];
const languages = [
  "English",
  "French",
  "German",
  "Dutch",
  "Swedish",
  "Danish",
  "Norwegian",
  "Finnish",
  "Spanish",
  "Portuguese",
  "Polish",
  "Arabic",
];
const negative = /\b(not|never|no|without|unable|cannot|only basic)\b/i;

export function workbookGates(
  location: string,
  body: string,
  claims: ConfirmedClaim[],
) {
  const clauses = body.split(/[\n;!?]|\.\s+/);
  const requiredLanguage = new Set<string>(),
    workCountries = new Set<string>();
  const recognized = new Set<string>();
  for (const clause of clauses) {
    if (negative.test(clause)) continue;
    for (const country of countries) {
      const pattern = new RegExp(
        "\\b(?:must be (?:legally )?authorized to work in|(?:legal )?work authorization (?:in|for)) (?:the )?" +
          country +
          "\\b",
        "i",
      );
      if (pattern.test(clause) && !/\bor\b|[\/]/i.test(clause)) {
        workCountries.add(country);
        if (
          new RegExp(
            "^\\s*(?:Candidates? )?(?:must be (?:legally )?authorized to work in|(?:legal )?work authorization (?:in|for)) (?:the )?" +
              country +
              "(?: is required|required)?[. ]*$",
            "i",
          ).test(clause)
        )
          recognized.add(clause.trim());
      }
    }
    for (const language of languages) {
      const pattern = new RegExp(
        "^\\s*(?:Fluent in " +
          language +
          "(?: is required)?|" +
          language +
          " fluency (?:is )?required)[. ]*$",
        "i",
      );
      if (pattern.test(clause)) {
        requiredLanguage.add(language);
        recognized.add(clause.trim());
      }
    }
  }
  const evidence = (kind: string, pattern: RegExp) =>
    claims.some(
      (claim) =>
        claim.kind === kind &&
        !negative.test(claim.evidence) &&
        pattern.test(claim.evidence.trim()),
    );
  const workPass =
    workCountries.size === 1 &&
    [...workCountries].every((country) =>
      evidence(
        "eligibility",
        new RegExp(
          "^(?:I (?:am )?)?(?:legally )?authorized to work in (?:the )?" +
            country +
            "[. ]*$",
          "i",
        ),
      ),
    );
  const languagePass =
    requiredLanguage.size > 0 &&
    [...requiredLanguage].every((language) =>
      evidence(
        "language",
        new RegExp(
          "^(?:Fluent in " +
            language +
            "|" +
            language +
            "[: ]+(?:fluent|native))[. ]*$",
          "i",
        ),
      ),
    );
  const residual = clauses
    .filter((clause) => !recognized.has(clause.trim()))
    .join(" ");
  const countriesInLocation = countries.filter((country) =>
    new RegExp("\\b" + country + "\\b", "i").test(location),
  );
  const limitedLocation =
    countriesInLocation.length === 1 &&
    workCountries.has(countriesInLocation[0]) &&
    /\bremote\b/i.test(location) &&
    !/\b(hybrid|on.site|from office)\b/i.test(location);
  return {
    recognized,
    residual,
    workPass,
    workCountries,
    languagePass,
    requiredLanguage,
    limitedLocation,
  };
}
