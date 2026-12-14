# Deployment runbook

Estimates for planning, without a measured production load test. Existing hardware requires no new hosting spend. Budget roughly USD 5–15/month for a small VPS or USD 15–40/month for a larger CPU host, excluding external services, storage, email, tax and inference. These are estimates, not quotes. No service has been purchased.

## Light

Start with 1 vCPU and 512 MiB RAM for a small single web process with external Postgres. Prefer 1–2 GiB, especially during imports. Do not target 256 MiB. Build separately. On Northflank or another container runner build the root Dockerfile, use its default command and set PORT, DATABASE_URL (postgresql+psycopg with TLS), SECURE_COOKIE=1 and INITIAL_PASSWORD as managed secrets. Keep one replica during migrations. Route HTTPS to PORT. Probe /health for process liveness and /ready for database connectivity and owner status. Remove INITIAL_PASSWORD after provisioning. Use an external scheduler running python -m backend.jobs if needed without Redis. With REDIS_URL set, run the separate worker and scheduler targets instead. Do not expose Redis, Postgres or local inference.

For a local lightweight Compose test copy .env.example to .env, configure the external URL and password, then run `docker compose --env-file .env -f infrastructure/light.yml up -d --build`. Without an external database, a standalone root image needs a persistent, radar-writable volume at /data. The standalone SQLite deployment is for one web process.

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
