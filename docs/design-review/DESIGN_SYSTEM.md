# ClientRadar AI design system

ClientRadar’s main decisions are whether to pursue an opportunity, which evidence supports the match, and what to prepare before applying. The workspace uses a forest-and-mineral palette, a restrained record layout, and an original radar mark. Radar AI’s compact robot is the one animated brand character. The existing geographic illustration on authentication connects the workspace to international opportunity discovery.

```text
Wide workspace                     Narrow workspace
Navigation | Breadcrumb + tools    Drawer + tools
           | Greeting + action      Greeting and actions
           | One four-metric strip  2 × 2 metric strip
           | Matches   | Actions    Recommendations
           | History   | Activity   Actions, history, activity
```

## Tokens and components

| Role | Light | Dark |
|---|---|---|
| Canvas | `#f3f6f3` | `#101a17` |
| Surface | `#ffffff` | `#172620` |
| Sidebar | `#f9fbf9` | `#13201c` |
| Text | `#192b26` | `#e8f3ee` |
| Secondary text | `#536861` | `#a8c2b6` |
| Primary button | `#175949` | `#276b58` |
| Signal surface | `#e1f0e8` | `#1e362c` |

- Self-hosted Plus Jakarta Sans Variable for English and IBM Plex Sans Arabic for Arabic. Arabic selects the Arabic family first. The Latin subset uses one 27,348-byte WOFF2 asset. Both families are licensed under SIL OFL 1.1. Body, section and page roles are 14, 17.5 and 28 px in the default browser scale. Dates and counts use tabular numbers. Text and layout follow the document direction. Mixed-direction names, titles and identities use `bdi` where needed.
- Spacing uses 4, 8, 12, 16, 20, 24, 32 and 40 px. Corners are 8 px for controls and 14 px for panels. Shadows are concentrated on floating controls and dialogs. Icons normally use 18 px. Header height is 64 px, the desktop rail 232 px and the wide content cap 1,480 px. Standard controls are 40 px, with 44 px targets in the mobile header and navigation drawer.
- The drawer replaces the sidebar at 900 px. Overview moves to one decision column at 700 px. The two-column metric strip and 360 px mobile header are intentional layouts. Breakpoints remain literal media queries for runtime compatibility. The 390 px rule compresses auxiliary chrome.
- Primary actions use a filled control, secondary actions a bordered control, and inline navigation a text action. Surface headings sit above dividers. Opportunity status uses both labels and color. Published contact, verified mailbox, self-reported sending and provider-confirmed sending retain distinct labels. The original `blue` preference value now selects the default Forest accent. Other saved accent values and preferences continue to use the existing API.
- Motion uses 140 ms interaction and 200 ms panel timing. The assistant SVG floats, blinks or responds to state. CSS honors OS and account-level reduced motion. The assistant has keyboard and screen-reader names, a native modal and focus return. Stop cancels the browser request and discards a late response. Server-side inference cancellation is provider-dependent.

## Page patterns

| Surface | Treatment |
|---|---|
| Authentication, registration and recovery | Shared split brand/form layout, compact fields, established provider controls, and mobile form priority. |
| Overview | Greeting and readiness, one four-metric strip, ranked rows with evidence, action queue, recorded charts and recent activity. |
| Discover, clients and Automation | Distinct source and action controls, grouped run and usage sections, reported counters behind disclosure. |
| Companies, startups and company details | Source evidence, compact market coverage, first-party links and disclosure for detailed records. |
| Opportunities and details | Identity, role, eligibility, score and time in a stable record header. Requirement and outreach actions remain accessible. |
| Professional profile and CV | Profile evidence section and a visually distinct master CV review surface. |
| Resume Studio | Dedicated navigation entry with job-linked records and expandable version selection, approval and export. |
| Portfolio | Portfolio-specific heading, structured filters, original project content and a responsive grid/list. |
| Outreach, applications, CRM and replies | Dedicated opportunity drafts and existing records in the same shell, with activity labels and editing controls. |
| Reports, usage, settings and support | Structured tables, consolidated operational disclosure, settings subnavigation, help content beside a private request form. |
| Radar AI | Persistent launcher, session thread, explicit AI consent, contextual questions, local help fallback, voice controls and activity feedback. |

The layout borrows general principles from Linear’s restrained shell, Attio’s record-first hierarchy, Vercel’s interaction consistency and Raycast’s keyboard-first search. The design uses original markup and visual assets. [Linear](https://linear.app/), [Attio](https://attio.com/), [Vercel Design](https://vercel.com/design), [Raycast](https://www.raycast.com/)
