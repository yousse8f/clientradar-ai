# Implementation log · 2026-12-14
1. OK Ryzen 7 PRO 5850U 16 threads, Radeon, 7.31 GiB RAM, C free 6.21 GB. Python 3.12.10 host, Node 24.22.1 npm 11.19.1 Git 2.56. Docker 29.10.1 Compose 5.8.1 missing desktop-linux pipe, WSL empty.

2. OK Empty main, origin checked. Static Vite replaces Next for single-process hosting.

3. OK SQLite and temporary PostgreSQL 17 roundtrips passed. Frozen baseline.

4. OK Argon2, hashed opaque sessions, same-origin custom header, rate caps and audit implemented.

5. OK Protected profile, settings, state, evidence and deletion routes.

6. Board APIs, hiring threads, approved RSS/Atom, JSON-LD and contact pages. Restricted platforms require authorized feeds. Live Greenhouse passed, others pending.

7. OK Domain and listing keys, snapshots, typed signals and conservative eligibility heuristics implemented.

8. Published role addresses and optional authorized verification adapter implemented. MX and service mocked.

9. Five OpenAI-compatible transports. Output restricted to source sentence indices. Live inference pending.

10. OK Weighted evidence score with profile matches, company feedback and manual adjustments. Review remote restrictions manually.

11. Native background tasks and minute scheduler, Celery/Redis option, cancellation and source checkpoints. Broker untested.

12. 20 navigation views, RTL, theme and real APIs wired. Some labels and data values remain English.

13. OK Lifecycle changes, notes, tags, due dates, manual adjustment and feedback persisted.

14. Cairo day/7/30-day snapshots, CSV/JSON and opt-in SMTP SSL. Delivery untested.

15. OK 11 pytest on each database including Celery memory transport, 2 Vitest, Edge, build. Live Greenhouse 730 new then 730 duplicates in isolation.

16. Full and lightweight Compose models validate with --no-env-resolution. Docker image build blocked by absent daemon.

17. Workflow on manual dispatch and pull requests includes PostgreSQL, audits, browser and Docker. Remote CI not executed.

18. Local npm and pip audits reported no known vulnerabilities. Hardened collection, verifier opt-in, migration snapshot and secret exclusions. Egress policy needs deployment review.

19. Native smoke passed. Release blocked on Docker build, Redis transport, provider and source acceptance, end-to-end retention and backup recovery checks. See TESTING.md.

20. OK GitHub main verified at c464c148c04ca9858604e06142cbc10b7ac45bab for all implementation and deployment milestones. Remaining validation tracked above.

## Cloud preparation · 2026-12-14

Root image defaults to a single production web process with locked migrations and secure cookies. GitHub Actions runs bounded PostgreSQL-backed discovery independently. Migration 002 adds batch recovery. See DEPLOYMENT.md for credentials and opt-in configuration and TESTING.md for verified local results. Live service acceptance remains open.

## 2026-12-20 · Production repair

- Remote main and SnapDeploy started at 95fdf6e. Auto Deploy on Push enabled for main. Production owner session had Secure, HttpOnly and SameSite Strict. Authenticated state took 922 ms and showed PostgreSQL, zero sources, zero listings and zero providers. Direct and pooled Neon read-only probes verified TLS and migration 002. No schema changes. SnapDeploy logs showed successful startup. GitHub Actions database secret added through the settings UI.
- Fixed missing Actions process flag, manual dispatch, AI inference probe and history, opt-in analysis, provider throttling, batched board ingestion, duplicate replay, company counts, progress and compressed overview. Local SQLite and PostgreSQL 17 each passed 18 tests. PostgreSQL TLS startup, restart and secure login passed. Ruff, TypeScript, 2 Vitest, build and Edge navigation across 20 views passed. Docker daemon unavailable.
- Isolated live Greenhouse import saved 1,060 listings in 17.45 seconds, then detected 1,060 duplicates in 3.60 seconds. 52 candidate listings across two companies require manual eligibility review. Overview measured 46 ms and 1,974 compressed bytes versus 209 ms and 144,844 bytes for full state. No model or dataset committed.

### First production release and acceptance

- GitHub main 1eada635ce28981d4610ed267f7042ca593a505a triggered a 193.099 second successful SnapDeploy build. Temporary HTTP 502/503 during replacement. After recovery root HTTP 200 in 0.902 s, readiness 200 in 0.650 s, anonymous overview and contacts export 401. Runtime logs showed zero errors and warnings. Dashboard navigation load event 1.093 s. Container snapshots 121 and 166 MB of 512 MB.
- Owner dashboard ran real discovery in 26 s. Stripe 741, Canonical 319, Remote empty. Saved 1,060 published application links, zero email addresses, 52 candidate listings across two companies before tightening location rules. Canonical public posting 6076909 matched evidence and saved CRM review note. Daily, weekly, monthly reports, CSV and JSON exports passed.
- Configured repository Actions database secret and DISCOVERY_ENABLED variable. Set discovery to 04 Cairo. GitHub run 50635071047 was refused before execution by an account billing lock. No billing changes. Direct execution of the same scheduler against Neon finished in 118 seconds with 1,060 duplicates and zero new records.
- Added verified GitLab, Grafana Labs and Elastic boards. Added page controls, market and CRM filters and Arabic labels. Retested 18 SQLite tests, two Vitest, lint, build, Edge and live replay. Stricter eligibility yielded 49 candidate listings from the original three boards. No provider key installed yet.

## 2026-12-20 · Evidence and operations
- Release 51c08b1 reached SnapDeploy. Root served index-CnG4BSim.js, readiness and favicon returned 200, anonymous overview and state 401. 502 responses observed during replacement. Windows owner credential rejected. No ignored .env.cloud.
- Git Credential Manager permitted push and read-only GitHub API checks. Run 50635071047 was blocked by account billing. DISCOVERY_ENABLED was 1. DATABASE_URL was the only Actions secret listed. No billing changes.
- Next release adds board freshness, daily caps, company attribution, CV section extraction and opt-in AI review, password rotation, worker catch-up and test coverage. See docs/ACCEPTANCE.md and TESTING.md. No hosting migration. Preserve profiles and existing contact history. Recheck public bundle after auto-deployment.

## 2026-12-21 • Serverless migration

Continued migration/v3-serverless from 9e3c6f3. Before migration Neon reported schema 004 and one user. Created private compute-free rollback branch rollback-before-v3-20261221. Applied additive migrations and limited database grants. Provisioned email-verified owner access through Neon Auth with public email signup disabled and shared OAuth removed. Legacy user credentials unchanged. Deployed https://clientradar-v3.clientradar-y8f.workers.dev using Workers Static Assets, Cron and Workers AI. See docs/V3.md for operations and rollback.

The previous hosted GitHub job failed without steps and the account usage endpoint returned 404. Disabled the legacy GitHub discovery variable (read back 0). The release workflow is manual and unprovisioned. SnapDeploy was not removed. A later legacy readiness check returned the sleeping container page. No paid changes or outreach.

Saved production V3 scores in radar_fit. Completed real Greenhouse and TED intake via the TypeScript handler using Neon from a one-off local verification process. No personal data was used in model probes. The initial tender AI output failed validation. After schema enforcement, Workers AI selected an indexed passage and stored the consulting classification for 834690-2026. These scope estimates do not determine bid eligibility.

### Scheduled verification and final deployment

- The 07:00 UTC Cloudflare run queued three jobs. The initial TED call and AI request failed. A temporary retry trigger processed Elastic and Grafana Labs and recovered TED on attempt two. Ten of ten queue entries complete including seven initial jobs. Removed temporary trigger.
- Error 5028 on the original AI binding prompted a switch to the account-listed Llama 3.3 70B fast binding. Scheduled inference succeeded for Bergen, 239 tokens. The source quote matched but the infrastructure label was unsupported. API now returns unknown in that case. Five attributed company descriptions verified. All 1,717 listings rescored again after tightening geography, mandatory terms and seniority. Counts unchanged.
- Cloudflare recorded 16.2 ms maximum observed cron p99 during combined processing. Split discovery, rescoring and AI onto separate hourly triggers at minutes 0, 1 and 2. Cloudflare version 7a042cff-2f52-4c89-a866-62abb875d9e3 is live. Verified trigger list and readiness. Split-cycle CPU and live owner authentication remain open. No public registration, billing or retirement of SnapDeploy.


## 2026-12-22 · Multi-user Worker

Started from 04253c3 on migration/v3-serverless. Production had one legacy profile and 1,718 listings. Created rollback-before-saas-20261222 without compute. Applied edge/saas.sql additively with verified TLS. The subsequent SET ROLE probe was denied by Neon. No additional membership was granted. Verified schema existence, grants through the Worker readiness query and unchanged legacy counts. Neon signup now requires verification with OTP mail and session revocation on reset. The application registration control is on. Existing owner access requires the configured verified Neon identity. The Google client was configured by the owner. Added MAIL_KEY via private secret input. Separate Gmail client credentials remain absent.

Pushed ee7866a and 97515b3 and deployed 850980ad-e4a5-44ef-b868-35b04b61b212. Follow-up a7d240d adds the administration integration kit and signed OAuth fixtures. Deployed 821e6428-69e9-4a7d-984f-c42d3b9a9bb4 to https://clientradar-v3.clientradar-y8f.workers.dev with existing Cron times. Public production browser screenshots are in docs/screenshots. No private screenshots, credentials, datasets, account fixtures or dumps shipped. No paid activations or outreach.

See docs/MULTITENANCY.md, docs/admin/ADMIN_API.md and TESTING.md. Production showed registration and Google enabled. Google redirected to the live identifier page. At last check no completed production session had provisioned a SaaS account. Owner OTP and real third-party authorization are still open. New members score authorized public job evidence in private queues. Manual email logs and drafts do not send email or infer inbox activity.

## Google callback repair · 2026-12-22

The Worker pinned 2026-09-01 and tried to construct the Google token request with redirect mode error. This mode is gated until 2026-12-22 in workerd. A live compatibility probe confirmed rejection. The exception occurred before the exchange could reach Google. Both Google secrets were available, AUTH_URL matched the Neon project, registration and Google were enabled, and the redirect URI, PKCE challenge and flow cookie were present. No owner-link conflict or schema failure was needed to reproduce it.

Commit 6f4cb2b uses the bounded manual-redirect helper and rejects redirects. It adds safe callback correlation references and stage diagnostics. Final Worker 077136df-4b91-4208-8f97-22cada2edf00 passed readiness, anonymous access rejection and the invalid-code and replay probes. No configuration change or database migration was needed. Real Google consent retry requested. No production session observed yet.