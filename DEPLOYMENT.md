# Deployment runbook

## SnapDeploy Free and Neon

1. Select clientradar-ai, repository yousse8f/clientradar-ai and branch main. Enable automatic deployments. Use repository root (.), Dockerfile at root, final stage production. Leave build command, start command, build arguments and volumes empty. Keep one replica, 0.25 vCPU, 512 MB, 100 hours/month and auto-sleep. No add-ons or keep-alive service.
2. Set Advanced Options → Port to 8000, or Container Settings → Port on the existing container. SnapDeploy injects PORT. The image binds 0.0.0.0 and runs python -m backend.serve. Use /health if a probe path is offered. Check /ready manually after deployment. See [SnapDeploy deployment](https://snapdeploy.dev/docs/deployment).
3. In Neon project super-forest-09587828 select production, neondb, neondb_owner and the pooled connection in Ohio. Copy the complete standard PostgreSQL URI without shell wrappers or quotes directly into the secret field. Keep SSL and channel binding. The app normalizes the driver, enforces verify-full with system trust and derives the direct Neon migration host by removing the -pooler suffix. No second URL is needed. Use a backup or isolated restore before deploying to an existing database.
4. Set these runtime values before the first successful start. Never paste secrets into build arguments, VITE variables, logs or chat.

| Name | Value |
| --- | --- |
| DATABASE_URL | Secret from Neon above, required permanently |
| INITIAL_PASSWORD | New unique random 20–256 character secret for first boot only |
| PUBLIC_HOST | clientradar-ai-bd973.containers.snapdeploy.app without scheme or slash, confirm against the assigned domain |
| APP_ENV | production (image default) |
| SECURE_COOKIE | 1 (image default) |

5. Deploy and check logs for “Schema and owner ready”. Alembic upgrades and first owner creation share a transaction and PostgreSQL advisory lock. Startup fails closed on errors. Inspect the failing configuration before retrying. Never downgrade a live database automatically. /health should return 200, /ready should return 200 and configured true. Check anonymous /api/state and /api/export/contacts/json return 401. Open / over HTTPS, sign in, verify the dashboard and sign out. Remove INITIAL_PASSWORD, redeploy and repeat login. Changing it never resets an existing owner.
6. Keep REDIS_URL absent for Actions. Do not set POSTGRES_PASSWORD, HOST, PORT or a local model URL. Use HTTPS only. Verify the proxy preserves Host and review egress and rate limits in SECURITY.md. Check memory under real workloads. The dashboard and exports still load full result sets. One worker, two SQL connections without overflow, serialized Argon2 checks and bounded HTTP concurrency reduce peak load.

## GitHub Actions

After successful provisioning, add DATABASE_URL as a repository Actions secret with the same pooled value. For restricted feeds, set AUTHORIZED_URLS on both SnapDeploy and Actions (exact comma-separated approved URLs). Enable only authorized sources. Set repository Actions variable DISCOVERY_ENABLED to 1 when ready. Restrict main and workflow changes to trusted maintainers. In Actions → Scheduled discovery → Run workflow select main for an immediate queue check. Do not run Beat alongside this workflow.

The runner connects to PostgreSQL directly without visiting SnapDeploy or using Redis. Four checks run daily at 02:17, 08:17, 14:17 and 20:17 UTC. At ten minutes maximum each this schedules up to 1,240 runner minutes in 31 days before manual runs, retries and other workflows. Check remaining account minutes and keep spending disabled. GitHub can delay or drop runs. See [GitHub scheduling](https://docs.github.com/en/actions/how-tos/troubleshoot-workflows).

A dashboard launch queues a job for the next check. Use Refresh in Live Discovery. Set the dashboard hour in Cairo time for a daily run within the following six-hour window. The default -1 disables automatic discovery. A queued or running job covers a due slot. A missed window can be run manually. Daily retention and report checks start at 07:00 Cairo, with weekly reports on Monday and monthly on day one. No email by default. A stopped runner can be reclaimed after 15 minutes on a later check. Completed sources and committed batches survive interruptions. A changed feed is replayed with existing uniqueness checks. Review Partial errors before choosing Resume.

## Optional integrations

- AI is off by default. Configure only authorized external services. The supported groups are OPENAI_KEY, OPENAI_MODEL, OPENAI_URL or GROQ_KEY, GROQ_MODEL, GROQ_URL or GEMINI_KEY, GEMINI_MODEL, GEMINI_URL. Each URL defaults to the provider HTTPS endpoint. Choose the primary model in Settings. The fallback reads its MODEL variable. No local runtime or weights are required.
- For owner reports only, mirror OWNER_EMAIL, SMTP_HOST, SMTP_PORT (465), SMTP_USER and SMTP_PASSWORD into Actions secrets and web settings before opting in. VERIFIER_URL and VERIFIER_KEY are optional web-only settings.
- Optional Celery mode replaces Actions. Only set REDIS_URL if a separate worker and scheduler are operating. Use Upstash TCP TLS on port 6379, rediss scheme, default username, encoded database password and database 0 without query options. Use the endpoint from the Upstash console. Certificate and hostname verification are required. Configure APP_ENV=production, DATABASE_URL and REDIS_URL on the dedicated worker and scheduler targets, plus applicable optional secrets. Disable DISCOVERY_ENABLED first. With Actions, Redis consumes zero discovery commands. The optional transport uses 30-second blocking waits, one prefetched task and no result backend. Beat and transport housekeeping can exceed free quotas. Monitor commands, storage and bandwidth. Prefer Actions on this plan.
- For later live checks create a temporary ignored .env.cloud with DATABASE_URL and optionally REDIS_URL. From the root run .venv/Scripts/python -m scripts.cloud_check then remove that file securely. This checks both PostgreSQL endpoints with SELECT 1 and, if supplied, publishes and acknowledges a synthetic message in a random temporary broker queue. No owner tables are read. A successful probe still requires separate worker acceptance.

For local lightweight Compose use the api target and a private test database. The default root image requires production PostgreSQL. Keep SQLite and plain Redis on isolated development networks only.

## Ubuntu VPS

Allow 2 vCPU, 2 GiB RAM and 20 GB disk minimum for small full-stack workloads, preferably 4 vCPU and 4–8 GiB. Budget 8–16 GiB RAM and extra disk for optional CPU inference. Build on a larger host if memory is tight.

1. Install Docker Engine with Compose. Clone the reviewed commit. In the project root copy .env.example to .env and chmod 600 .env. Generate independent long random alphanumeric POSTGRES_PASSWORD and INITIAL_PASSWORD values. Use at least 24 characters. Set SECURE_COOKIE=1 behind TLS. Keep defaults for direct local HTTP testing. Leave discovery disabled until sources have been authorized.
2. Run `docker compose config -q`, then `docker compose up -d --build`. Check `docker compose ps`, `docker compose logs api worker scheduler` and `curl -f http://127.0.0.1:8000/ready`. Remove INITIAL_PASSWORD and recreate affected services. Keep .env outside source control. Apply the network controls in SECURITY.md.
3. The API serves the built dashboard. To use the separate nginx frontend run with --profile split on port 8081. Add --profile ai for Ollama only if hardware permits. No weights are downloaded by the app. If already installed, select qwen2.5:3b or a locally provisioned quantized model. llama.cpp requires a separately configured OpenAI-compatible /v1 endpoint. All provider URLs are server-controlled. A fallback model must be explicitly set. Remote API keys may incur charges.
4. Check login, source permissions, a manual run, queue activity and a generated report before enabling scheduling. Never run concurrent migrations or multiple beat instances. After a crash cancel a stuck job and resume. Review logs for delivery errors.

## Storage and recovery

Named volumes hold PostgreSQL, Redis and optional models. Back up before every upgrade and on a daily schedule. Run the following on Ubuntu from a private folder with Compose configured. Keep a separate encrypted copy. Avoid Windows PowerShell binary redirection.

```sh
umask 077
docker compose exec -T db pg_dump -U radar -Fc radar > radar.dump
docker compose exec -T db createdb -U radar radar_restore
docker compose exec -T db pg_restore --exit-on-error -U radar -d radar_restore < radar.dump
```

Check row counts and owner login on the isolated restore. During a maintenance window stop writers, switch the database URL to the verified restore and run migrations with the corresponding image. Compose sets the URL in x-runtime, overriding .env. Retain the old database until verified. For SQLite stop both native processes and copy radar.db and any journal files to secure storage. Restore into an empty directory before starting with its URL. Backup restoration is untested.

## Optional services

Set OWNER_EMAIL, SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASSWORD for implicit TLS delivery. Enable only after testing the owner mailbox. VERIFIER_URL and VERIFIER_KEY enable manual mailbox checks against an authorized HTTPS adapter. It must accept a bearer-authenticated JSON POST with email and return the identical email plus boolean mailbox_verified. Only an affirmative response earns Verified. Protect third-party credentials and review data transfer terms.

Manual workflow dispatch starts a run outside the schedule window when a source is enabled and no other job is active. For unattended analysis set GROQ_KEY in both services and enable automatic analysis in AI Control Center. The Actions job sets DISCOVERY_ENABLED internally. Leave it unset on SnapDeploy for immediate dashboard execution.
