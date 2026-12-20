# ClientRadar acceptance record · 20 December 2026

## Scope

All 20 navigation destinations were opened in Edge against an isolated FastAPI installation. The status below covers the actions backed by evidence, and distinguishes gaps in broader acceptance. Navigation alone does not establish that every action works. Production owner access failed with 401. No owner secrets or production fixtures were copied.

| View | Controls and functions | Status and evidence |
| --- | --- | --- |
| Overview | Counts, daily qualified target, market and skill demand, top links | Partially functional. Live board replay checked both payloads. Owner totals unknown. |
| Live Discovery | Run, progress, refresh, cancel and resume | Partially functional. Real ingestion, restart, replay and bounded scheduler tested locally. GitHub runner blocked. |
| Companies | Search, select company, website, checked date | Fully functional in the isolated browser path. Official website accuracy requires source review. |
| Company Details | Search, paginate, sort, filter, application link, eligibility, scoring, proof, analysis, CRM and activity | Partially functional. Browser verified page two, search, evidence and CRM. Employer statements are attributed. Independent information requires an approved page. |
| Contacts | Search, review status, export, verify, remove | Partially functional. Official page found, no live email or external verifier acceptance. |
| Opportunities | Search, match type, score, market, stage, select and export | Partially functional. Filters and exports implemented. Exhaustive combinations unverified. |
| Remote Jobs | Geography, restrictions and worldwide signals | Partially functional. Review restrictions and work authorization manually. |
| Freelance Projects | Explicit freelance records, filters, export | Unverified against a live authorized freelance feed. |
| Funding Tracker | Funding source records | Unverified against a live authorized feed. Launch and request filters available under Opportunities. |
| High Priority Leads | Qualified records with recent board evidence | Partially functional. Positive fixtures passed. No owner-qualified live examples. |
| AI Research | Configure, analyze, inspect sourced sentences | Partially functional. Strict extraction, cache, injected failures and fallback tested. Live Groq unverified. |
| Professional Profile | Manual skills, experience, preferences, market shares, private CV extraction and activation | Partially functional. Profile save and reload tested. PDF and DOCX tested through owner API. OCR, conflict resolution and original file download missing. |
| Portfolio | Create, edit, remove, link screenshots, suggest technologies, review provider evidence | Partially functional. Browser roundtrip and local extraction verified. Provider response tested with a double. No independent proof verification. |
| Outreach CRM | Stage counts and filters, notes, feedback, follow-up date, adjustment | Fully functional in local CRM flow. Owner production updates unverified. No automated outreach. |
| Follow-ups | Open opportunity, close task | Fully functional in API flow. UI closure unverified. |
| Daily Reports | Daily, weekly, monthly generation and downloads | Partially functional. Daily browser test passed. Report email unverified. |
| Data Sources | Add approved sources, website and slug validation, enable and disable | Partially functional. Live Greenhouse and official Canonical metadata confirmed. Other adapters need authorized acceptance. |
| AI Control Center | Provider, fallback, model, probe, auto-research, recent history | Partially functional. Unconfigured state tested in Edge. Hosted inference unverified. |
| System Monitoring | Provider, database, scheduler heartbeat, recovery totals, job errors, audit | Partially functional. No external uptime guarantee, provider resource telemetry or complete per-agent tracing. |
| Settings | Target, seven weights, daily limits, retention, Cairo hour, owner reports, change password | Partially functional. Rotation revokes other sessions in isolated tests. Owner-only provisioning, no multi-tenant registration. |

## Additional requirements

Contract, request, directory and startup signals are filterable types. Separate client qualification, documented outsourcing research, multilingual semantic matching, persistent per-agent histories and public account registration are incomplete or missing. No real invoice or hosted provider logs were accessible. Existing owner bootstrap is retained. Application links are distinct from verified mailboxes.

## Endpoint inventory

All paths below except health, readiness and login require an authenticated owner. All writes require the custom request header. Tests cover representative protection boundaries.

| Requests | Local acceptance |
| --- | --- |
| GET /health, /ready, POST /api/login, /api/logout, /api/account/password | Readiness, login, cookie flags, logout, invalid password and session revocation tested. Health returns liveness only. |
| GET /api/overview, /api/state, /api/progress | Live ingestion and empty progress tested. |
| POST /api/profile, /api/details, /api/cv, /api/capabilities, /api/professional/review | Profile and project saves, version selection, bad documents, synthetic PDFs and DOCX passed. Provider selection simulated in tests only. |
| GET /api/company/{id}/description, /api/evidence/{id} | Live employer statement and browser fixture proof checked. |
| GET /api/providers, POST /api/providers/test, /api/research/{oid} | Access, fallback, cache and error behavior tested. Provider availability unverified. |
| GET /api/kinds, POST /api/sources, /api/toggle/{sid}, /api/run, /api/cancel/{id} | Source creation and job processing tested. Cancellation and toggle require additional browser acceptance. |
| POST /api/crm/{id}, /api/close/{id}, /api/reports/{period}, GET /api/export/{kind}/{ext} | Local CRM update, close, daily generation and CSV tested. Other formats need production acceptance. |
| POST /api/verify/{id}, DELETE /api/contact/{id}, POST /api/settings | Verification service unverified. Local validation and settings covered. No production deletion test. |

## Operating constraints

The Actions schedule is 02:17, 08:17, 14:17 and 20:17 UTC. The worker takes the latest daily Cairo slot, recovers jobs stale for 15 minutes and retries recent partial runs up to twice. The hourly setting of -1 disables daily discovery. Without Redis or an external scheduler, the production entrypoint starts a worker on boot and every six hours while awake. HOSTED_SCHEDULER=0 disables that fallback. The worker makes no HTTP wake-up requests. It cannot start a sleeping container. An external scheduler still needs access to the database and a functioning runner.

Automatic research checks the last day's logged provider calls, reserves room for fallback and selects up to three separate companies per invocation. The conservative 12-call budget counts application attempts. Transport retries, token usage and manual requests still require provider-side limits. The scheduler heartbeat is evidence of execution only. Failure before database access leaves no heartbeat.

Reproduce tests using TESTING.md. To repeat the authorized company check, run .venv/Scripts/python -m scripts.live --company. Only use --ai with a valid, free, authorized model key. Never place credentials in tracked files.
