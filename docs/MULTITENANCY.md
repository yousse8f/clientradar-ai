# ClientRadar Worker tenancy

This document supersedes the single-owner access and registration portions of [V3](V3.md). The old Python deployment and its credentials remain separate. Deploy the Worker from migration/v3-serverless. The Vite default build is the rollback interface. Use npm run edge in frontend before publishing the Worker.

## Identity and sessions

The Worker trusts the managed Better Auth session response or a Google identity token validated on the server. Credentials and password hashing remain in Neon Auth. Require OTP verification, verification email on signup and revocation on reset. Never use the legacy password table for SaaS authentication. Account email and identity subject are unique. A provider email collision cannot merge accounts. Owners sign in through verified Neon email with the pinned provider ID before explicitly linking Google in Account & AI. Google-only accounts cannot unlink their only sign-in method.

Both Google OAuth web clients must register exactly

```
https://clientradar-v3.clientradar-y8f.workers.dev/api/auth/callback
```

Use Google Auth Platform to configure consent and add test users when required. Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET as private Worker secrets. The login client uses only openid and email. The optional Gmail client requires GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET, the Gmail API, consent to gmail.metadata and a random 32-byte base64 MAIL_KEY. Keep projects separate to isolate consent and revocation. Do not replace MAIL_KEY without a token migration or revocation. Restricted scope approval may be required before broad release. See [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) and [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes).

The callback consumes a five-minute, single-use browser-bound state, checks the configured origin, exchanges the authorization code with PKCE S256 and validates signed ID tokens against Google's JWKS, issuer, audience, authorized party, expiry, nonce, subject and verified email. Google session identifiers are random, stored hashed and expired after an hour. Email cookies carry the managed signed session token. Secure, HttpOnly and SameSite Strict apply to sessions. Only the flow cookie uses Lax for the top-level callback. Logout clears both. Keep any reverse proxy from logging callback query strings, cookies or auth bodies. Use HTTPS and no-store for private responses.

Linking and disconnect require a login within 15 minutes. Gmail refresh tokens use AES-GCM with a random IV and tenant/provider additional authenticated data. Only ciphertext is persisted. Disconnect requests revocation before removal. No mailbox sync or sending is enabled. The provider-keyed mailbox table can support Outlook with a separate consent, token, revocation and key policy.

## Data boundaries

The additive [migration](../edge/saas.sql) targets the V3 database with a restricted radar_v3 LOGIN. The existing public profiles, reports, queue, CRM, scoring and usage remain the owner workspace. No records move. A unique legacy marker routes that one verified identity to public tables. New accounts never create legacy users. Each has a UUID independent of authentication method. Super administrator privileges alone cannot select the legacy workspace.

For new identities, the Worker sets radar.uid and search_path to workspace,public inside the same Neon HTTP transaction as each query. Transaction-local values disappear on commit or rollback. Workspace tables default tenant from the authenticated UUID and use PostgreSQL row security for both reads and writes. The Worker role must never own those tables or have BYPASSRLS. The database owner and platform operational views are privileged. The application role still has legacy grants and controls the transaction setting. RLS is defense in depth against missing predicates, not a boundary against a compromised Worker. Never expose arbitrary SQL or client-selected tenant IDs. See [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html).

| Data | Boundary |
|---|---|
| Public catalog | Shared employer facts, authorized board job evidence and procurement descriptions. Workspace views discard owner status, notes, analysis and contacts |
| Profile and assessment | Browser parses PDF, DOCX or text. Only reviewed structured data and extracted text persist in the profile. Raw files never leave the browser. Limits of 3 MB per file, 24,000 extracted characters, eight versions, 60 projects and 400 KB per save apply |
| Recommendations | Tenant and opportunity composite key, profile revision, local analysis and usage. Matching uses activated CV skills and documented responsibilities |
| CRM and exports | Private activities, follow-ups, tender annotations, reports, manual drafts, contacts, application logs and company bookmarks. CSV built from the authenticated report response |
| Background work | One authorized public collector, private matching queues and AI budgets. New accounts run bounded matching against the catalog. Pausing an in-flight job does not recall already completed computations |
| Administration | Pseudonymous operational projections and append-only events under the runtime role. No file, secret, email-content or support impersonation endpoint |

A new user starts with empty private evidence. Public listings and buyer counts can be visible before any match exists. Sent and reply counts represent manually logged events. No automatic outreach occurs. Discovery and AI are bounded by small per-account daily limits. The hourly scheduler rotates active tenants. This favors zero-cost operation over throughput. Profiling at larger tenant counts, provider limits, retention, backup recovery, external compliance and sustained free-tier CPU remain open.

## Release and rollback

Create a private restore branch without compute. Verify the legacy schema and tenant count, apply edge/saas.sql with verified TLS as migration owner, and retain restricted Worker credentials. Provision secrets through Cloudflare. Run the isolated tests from TESTING.md and production asset build. Deploy using Wrangler with existing secrets and verify /ready, /api/auth/options, anonymous access rejection and Cron bindings. Enable signup only with both provider verification and platform controls in place. Recheck live sign-in, logout, linking and negative tests before expanding use.

To roll back, close new membership in platform settings and Neon, disable scheduled intake and restore the previous Worker version. Do not drop tables or overwrite the database. Existing SaaS members will be unavailable on a single-owner release. Reconcile later writes before restoring any backup. The private rollback branch created for this change is rollback-before-saas-20261222.

## Google callback troubleshooting

The Worker pins compatibility date 2026-09-01. The Fetch redirect mode error is unavailable on this date. Use the existing bounded request helper with manual redirects for token exchange and revocation. Reject every non-2xx response and never forward an authorization code, verifier or client credentials to a redirect destination. See [Cloudflare's fetchRedirectError gate](https://github.com/cloudflare/workerd/blob/main/src/workerd/io/compatibility-date.capnp).

Each handled callback receives a random X-Request-ID. The failure and linking pages show this support reference. Match it to target in the security event list or to correlationId in a filtered Worker console stream. Keep request URLs, headers, provider payloads, exception text and personal identifiers out of diagnostic exports. Credentials and codes must stay private.

- callback or state_lookup indicates missing browser binding, provider cancellation or an expired or consumed flow. Start a new sign-in in the same browser.
- token_transport distinguishes invalid_grant, invalid_client, redirect_mismatch, redirects and transport exceptions. Recheck the web client and exact production redirect before making configuration changes.
- id_token includes issuer, audience, signature, nonce and verification checks. Never relax validation to accept a failed token.
- account_lookup with link_required means automatic admission was refused. Use an existing verified account session and explicit linking. A suspended account requires a separate administrative review.
- link, mailbox and session distinguish persistence failures. SQL codes 23505 and 42501 indicate a uniqueness conflict and insufficient privileges respectively. Never manually join accounts by email alone.