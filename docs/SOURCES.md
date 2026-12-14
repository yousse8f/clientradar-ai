# Source contracts

Open Data Sources, confirm permission and enter a board slug, exact company name and official HTTPS website. The operator is responsible for the company-to-board mapping. Domains merge www aliases. Test with one board at a time. The opt-in smoke script uses the public Stripe Greenhouse board. No sources are seeded.

- greenhouse, ashby and lever accept public board slugs. Listings are evidence as of collection. Check links before applying. Closed listings are not automatically withdrawn.
- hn accepts the numeric ID of a Who is hiring thread. Only the first 100 search hits are examined. Replies require a matching thread title, delimiter and hiring language. Treat these as unconfirmed requests. Names are self-reported and name hashes cannot reliably merge into domain-based companies.
- Add exact, comma-separated URLs to AUTHORIZED_URLS and restart all processes. company reads organization JSON-LD and meta descriptions. careers reads JobPosting JSON-LD. contact reads official role mail and the page URL. All three require the same domain as the company.
- jobs, freelance, launch, funding and directory take single-company RSS/Atom feeds with HTTPS item links. Only use feeds curated for that category. The other named platform interfaces accept authorized, company-specific RSS/Atom feeds as research leads. No authenticated marketplace connector, scraping or source account is enabled. Multi-company feed entries would be misattributed.
- Cache duration is 15 minutes with four entries per process. A shared lock spaces requests per host by at least two seconds. Errors such as access denial require operator review. Never work around a denial.

The daily counter requires a matching skill, published listing channel or validated role address, listing category and remote signal without a detected restriction. Remote unknown may include ineligible listings. Worldwide signals are heuristic and need manual Egypt eligibility checks. Market percentages guide tie-breaking and comparison with observed counts. They do not enforce source quotas. Scores reflect evidence and feedback, never conversion probabilities.
