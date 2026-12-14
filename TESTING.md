# Verification record · 2026-12-14

From the repository root after native installation

```powershell
.venv\Scripts\python -m pytest -q
.venv\Scripts\ruff check --select E9,F63,F7,F82 backend research_engine ai_engine tests scripts infrastructure
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
.venv\Scripts\python scripts/browser.py
```

The browser harness requires installed Edge on Windows. CI uses Chromium. TEST_DATABASE_URL must only ever refer to an empty disposable database. Tests migrate down to base and drop tables. Defaults use a temporary SQLite file. On Windows reproduce the local PostgreSQL check with the following isolated test-only package.

```powershell
npm.cmd install --prefix .local --ignore-scripts --no-fund @embedded-postgres/windows-x64@17.0.0-beta.14
.venv\Scripts\python scripts/postgres.py
```

- 11 pytest tests passed on SQLite and the same 11 passed on a transient PostgreSQL 17 cluster. Coverage includes migration up/down/up, login, request headers, discovery, scoring, deduplication, validation, evidence selection, hostile outputs, restricted URLs, fallback and cache, CRM, reports, scheduler, partial resume and a Celery worker on memory transport. Provider, verifier and DNS responses are test doubles.
- Two Vitest tests passed. TypeScript checks, targeted Ruff checks and production build passed. Vite warned about ignored use-client directives in lucide-react. Starlette warned of future test-client transport changes.
- One Playwright test passed in headless Edge against compiled static assets and real FastAPI. Login, profile save, report, RTL and logout exercised. A previous run failed temporary database cleanup after passing assertions. Switching from subprocess termination to graceful threaded shutdown resolved the lock.
- With permission run `.venv\Scripts\python -m scripts.live`. A public Greenhouse request returned 730 Stripe listings at test time. Worker pass one stored 730 in a temporary database and cached replay recognized all 730 duplicates. This measures ingestion only. No collected dataset is shipped.
- npm install audit and pip-audit of requirements.lock reported no known vulnerabilities. Compose config with --no-env-resolution validated both manifests. The Docker Desktop engine pipe was missing. Images, Redis, remote CI, restore, external verification service, other live sources, inference, SMTP, scale and cloud deployment remain unverified. No model was downloaded and no email was sent.
