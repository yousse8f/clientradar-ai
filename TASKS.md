# Acceptance checklist
- [x] 1. Inspect hardware, Docker and Git OK Ryzen 7 PRO 5850U 16 threads, Radeon, 7.31 GiB RAM, C free 6.21 GB. Python 3.12.10 host, Node 24.22.1 npm 11.19.1 Git 2.56. Docker 29.10.1 Compose 5.8.1 missing desktop-linux pipe, WSL empty.
- [x] 2. Design monorepo and native runtime OK Empty main, origin checked. Static Vite replaces Next for single-process hosting.
- [x] 3. Schema, unique keys and migration roundtrip OK SQLite and temporary PostgreSQL 17 roundtrips passed. Frozen baseline.
- [x] 4. Owner login, CSRF and throttling OK Argon2, hashed opaque sessions, same-origin custom header, rate caps and audit implemented.
- [x] 5. Protected APIs and configuration OK Protected profile, settings, state, evidence and deletion routes.
- [ ] 6. Authorized source adapters and live check Board APIs, hiring threads, approved RSS/Atom, JSON-LD and contact pages. Restricted platforms require authorized feeds. Live Greenhouse passed, others pending.
- [x] 7. Evidence ingestion and deduplication OK Domain and listing keys, snapshots, typed signals and conservative eligibility heuristics implemented.
- [ ] 8. Contact validation and retention Published role addresses and optional authorized verification adapter implemented. MX and service mocked.
- [ ] 9. AI providers and extractive validation Five OpenAI-compatible transports. Output restricted to source sentence indices. Live inference pending.
- [x] 10. Weighted scoring and eligibility OK Weighted evidence score with profile matches, company feedback and manual adjustments. Review remote restrictions manually.
- [ ] 11. Worker, scheduler, checkpoints Native background tasks and minute scheduler, Celery/Redis option, cancellation and source checkpoints. Broker untested.
- [ ] 12. Responsive bilingual dashboard 20 navigation views, RTL, theme and real APIs wired. Some labels and data values remain English.
- [x] 13. CRM history and reminders OK Lifecycle changes, notes, tags, due dates, manual adjustment and feedback persisted.
- [ ] 14. Reports, exports and delivery Cairo day/7/30-day snapshots, CSV/JSON and opt-in SMTP SSL. Delivery untested.
- [x] 15. Integration and browser tests OK 11 pytest on each database including Celery memory transport, 2 Vitest, Edge, build. Live Greenhouse 730 new then 730 duplicates in isolation.
- [ ] 16. Container builds and Compose Full and lightweight Compose models validate with --no-env-resolution. Docker image build blocked by absent daemon.
- [ ] 17. CI gates Workflow on manual dispatch and pull requests includes PostgreSQL, audits, browser and Docker. Remote CI not executed.
- [ ] 18. Security and secrets review Local npm and pip audits reported no known vulnerabilities. Hardened collection, verifier opt-in, migration snapshot and secret exclusions. Egress policy needs deployment review.
- [ ] 19. Readiness review Native smoke passed. Release blocked on Docker build, Redis transport, provider and source acceptance, end-to-end retention and backup recovery checks. See TESTING.md.
- [x] 20. Documentation and GitHub delivery OK GitHub main verified at c464c148c04ca9858604e06142cbc10b7ac45bab for all implementation and deployment milestones. Remaining validation tracked above.

## Cloud release follow-up
- [x] Production entry point, TLS configuration, queue recovery, opt-in workflow and local tests recorded in TESTING.md.
- [ ] Verify Docker build and memory, configure SnapDeploy and Neon, verify public authentication and enable authorized Actions discovery. Test Upstash credentials and Celery transport before optional broker adoption.

## Production repair · 2026-12-20
- [x] Verify public readiness, protected state, owner session flags, live Neon TLS and schema 002, SnapDeploy auto-deploy configuration.
- [x] Test compact overview, public board batch import, duplicate replay, provider diagnostics, 20 views and TLS restart locally.
- [x] Deploy through SnapDeploy, verify dashboard discovery, direct scheduler replay, CRM note, report exports and memory samples.
- [ ] Resolve GitHub account billing lock through support, verify hosted runner and cron. Test free-tier inference after secure key provisioning. See PROGRESS.md.

## Permanent operation and matching · 2026-12-20
- [x] Reproduce Canonical from the public board, replace scoring and dropdown, add profile, CV and portfolio evidence and owner password rotation.
- [x] Exercise real company description, public contact page, source replay and synthetic browser journey. See docs/ACCEPTANCE.md.
- [x] Add bounded worker catch-up, retries, heartbeat and availability checks. No temporary observation requirement.
- [ ] Verify live owner access, Groq inference, external runner unlock, no-sleep hosting and remaining dashboard acceptance gaps.

## Serverless migration • 2026-12-21

- [x] Verify Neon Free, back up production, migrate additively and use restricted database grants.
- [x] Deploy Worker with Static Assets, managed authentication, queue, Cron configuration and Workers AI. Keep SnapDeploy rollback.
- [x] Rescore 1,717 records, verify Canonical, run six enabled boards and import five distinct public buyers. Test validated AI inference.
- [x] Exercise eleven screens, browser CV parsing, portfolio, report export and RTL with isolated fixtures. Test PostgreSQL role and queue recovery.
- [ ] Complete live owner OTP, reset and dashboard acceptance. Verify scheduled completion, quota behavior and recovery at scale. Test restore into an isolated branch.
- [ ] Provision a verified free Groq key if available. Resolve GitHub runner access before enabling release CI. Do not run application discovery on Actions.
- [ ] Validate genuine freelance feeds, supplier eligibility, verified professional contacts, full localization and multi-user isolation before expanding access. Keep registration off.

- [x] Confirm provider-scheduled board runs, unattended TED retry and actual Workers AI binding inference. Verify unsupported scope is shown as unknown.
- [ ] Measure split-stage CPU on subsequent scheduled cycles. Confirm owner login before retiring the previous deployment.


## SaaS release · 2026-12-22
- [x] Inspect origin and live architecture, retain legacy owner, create compute-free rollback branch, migrate and verify Worker readiness.
- [x] Add verified email flows, Google identity callback, separate Gmail consent, encrypted token storage, onboarding, bilingual UI and per-account workspaces.
- [x] Run isolated PostgreSQL authorization, permission, audit, signed provider fixture and browser tests. Publish v1 contract, client, collection and local documentation viewer.
- [x] Deploy frontend, Worker and three triggers. Verify live public UI, signup availability, Google redirect, RTL and anonymous access controls.
- [ ] Complete actual Google consent, callback and owner link through a real browser. Verify live email delivery, password recovery, login, logout, private accounts and authorized admin access. Never share OTPs or secrets.
- [ ] Configure separate Gmail credentials and validate consent/revocation. Test the developer's eventual admin origin. Review source coverage, free tier at scale, retention, backup restore, localization and accessibility. No automated outreach or paid activation.

## Google callback repair · 2026-12-22
- [x] Inspect authentication events, registration controls, active bindings, database privileges and constraints. Reproduce exchange failure and verify runtime compatibility via filtered live Cloudflare logs.
- [x] Reject redirects with manual mode, add redacted stage and correlation diagnostics, and test invalid grants, replay, wrong audience, owner collisions, signing and workspace isolation.
- [ ] Confirm a real Google login after repair with consent in the account holder's browser. Request only a support reference if it fails.