# ClientRadar administration API v1

Production base `https://clientradar-v3.clientradar-y8f.workers.dev/api/v1/admin`

[OpenAPI 3.1](openapi.json) defines each operation, request, response, constraint, cookie and permission. [Integration](ADMIN_INTEGRATION_GUIDE.md) covers browser sessions and local setup. [Access matrix](ADMIN_PERMISSIONS.md) covers roles and exceptions. No dashboard or API keys ship with this package.

| Method | Resource | Permission | Semantics |
|---|---|---|---|
| GET | /overview | overview.read | Account and disabled counts plus rolling 24-hour job and AI reservations |
| GET | /users | users.read | Pseudonymous account IDs, roles, state, usage and overrides. Filter by ID or role |
| PATCH | /users | users.status | Set disabled true to suspend or false to reactivate. Invalidates sessions |
| GET | /permissions | users.read | Maximum grants by role |
| PATCH | /permissions | roles.write | Replace account denied permissions within the role ceiling. Empty array clears restrictions |
| PATCH | /roles | roles.write | Replace role and invalidate sessions |
| PATCH | /entitlements | settings.write | Replace the feature and quota overrides. Preserves permission restrictions |
| GET | /settings | settings.write | Current defaults, model, provider, schedule, exclusions, plans and announcement |
| PATCH | /settings | settings.write | Merge top-level changes. Arrays replace in full |
| GET | /sources | settings.write | Greenhouse board inventory. Filter by board. The enabled field reflects source authorization |
| GET | /jobs | jobs.write | Operational state only. Filter by state |
| PATCH | /jobs | jobs.write | Provide account UUID and job ID. Pause running or queued work, resume paused or failed work, or cancel active work |
| GET | /health | health.read | Database connectivity and UTC scheduler heartbeat |
| GET | /errors | logs.read | Sanitized Worker errors. Filter by action |
| GET | /security | audit.read | Authentication and access events. Filter by action |
| GET | /audit | audit.read | Requested and applied actions, actor, target and timestamp. Filter by action |

Lists accept `?limit=25&offset=0&q=term`. Maximum limit 100, offset 100000, search 80 characters. Search uses case-insensitive SQL pattern matching. Advance by the limit until fewer items return. Concurrent writes can shift pages. Users and events are newest first. Sources sort by ID.

### Example exchange

After login, the browser supplies the HttpOnly cookie. A fictional example follows.

```http
GET /api/v1/admin/overview HTTP/1.1
X-Radar: 1
```

```json
{"users":3,"disabled":0,"jobs":2,"calls":1}
```

Collect a separate explicit confirmation before **each** PATCH. Never automatically replay mutations.

```http
PATCH /api/v1/admin/settings HTTP/1.1
Content-Type: application/json
Origin: https://clientradar-v3.clientradar-y8f.workers.dev
X-Radar: 1

{"changes":{"hours":[1,7,13,19],"reports":true},"confirm":"CONFIRM"}
```

Success returns `{"ok":true}`. Failure example `{"error":"permission_or_fresh_login_required"}`.

| Status | Handling |
|---|---|
| 400 | Correct JSON, query parameters or content type. Keep bodies within 8192 bytes |
| 401 | Sign in again |
| 403 | Check permissions, session age, origin, CSRF header and self-change restrictions |
| 404 | Unknown resource or account |
| 409 | Re-fetch the affected record. State changed or account protected |
| 422 | Correct field, confirmation or approved provider/model pair |
| 429 | Back off for at least one minute. Worker limits API requests to 120 and auth attempts to 5 per minute per IP at the edge |
| 503 | Check readiness and audit before retrying. A failed response may follow a committed change |

### Settings

Platform booleans include registration, google, cv, portfolio, discovery, remote, startup, freelance, integrations, emailGeneration, sending, reports, scheduled and maintenance. Global false wins over individual true. Registration, maintenance and operational settings are platform-only. Existing members retain access when new membership closes. Independently close signup in Neon to block provider-only account creation. Maintenance stops workspace traffic and scheduled runs. Auth and administrative recovery stay available.

The owner has historical 12 AI and 24 discovery reservations per day. New accounts default to 3 and 4. Per-user quotas override defaults. Scheduled AI has a shared target of 12 calls in a rolling day. Hours are UTC, 0–23. Set disabledSources to authorized board IDs to exclude, including 0 for TED. Re-enabling never authorizes a new source. Plans define names and ceilings only. No payment, subscription or plan assignment occurs.

Only Workers AI with `@cf/meta/llama-3.3-70b-instruct-fp8-fast` or Groq with `openai/gpt-oss-20b` is accepted. Groq requires a separately provisioned GROQ_KEY. Credentials are never read or written by this API. Provider switches affect future calls. Sending and AI email generation are reserved controls with no live delivery service. Startup and freelance filters cannot create unavailable feed coverage. User drafts are manual.
### Support email

The existing settings permission controls the optional supportEmail setting. PATCH settings accepts a confirmed changes object with supportEmail set to a valid address or null. A null value uses SUPPORT_EMAIL from the Worker environment. The workspace only presents a contact action when a valid address is configured.
