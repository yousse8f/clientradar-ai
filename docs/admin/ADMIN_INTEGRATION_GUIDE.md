# Integrating the separate dashboard

Use Node 24. Run from the repository root.

```powershell
npm.cmd --prefix edge ci
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run edge
npm.cmd --prefix edge run check
node edge/contract.mjs
node docs/admin/viewer.mjs
```

Open the generated loopback URL in your browser. The schema viewer uses an unpredictable path, binds only to 127.0.0.1, and loads no remote scripts. Stop it with Ctrl+C. The schema is a developer artifact. Never deploy the repository or its docs directory as public Worker assets.

### Sessions

1. Send administrators through the main site's sign-in page. Email login uses POST /api/auth/login with email and password, or /api/auth/code then /api/auth/verify with email and otp. Use JSON, same-origin, X-Radar 1. Google starts with POST /api/auth/google and a top-level navigation to its returned URL. The Worker performs token exchange. No dashboard OAuth client is required.
2. The browser stores the Secure HttpOnly SameSite Strict __Host-radar cookie. Google sessions last one hour. Email cookies last one hour or eight hours when remember is on, subject to provider expiry. Admin operations require a fresh login every 15 minutes. Reauthenticate through the app. POST /api/auth/logout with an empty JSON object to sign out.
3. Prefer a same-origin route or two HTTPS origins under the same registrable site. Set ADMIN_ORIGIN to the one exact dashboard origin including scheme and non-default port without a trailing slash. By default foreign origins are denied. CORS does not override SameSite. Unrelated domains need a trusted same-origin gateway. Do not relax cookie security or copy cookies into client code.
4. Use the typed [client](client.ts) in a React component or Next.js client component. Treat IDs as opaque. Only expose actions available to the operator. The server checks permissions again.

```tsx
'use client'
import { useEffect, useState } from 'react'
import { administration } from './client'
const admin = administration('/api/v1/admin')
export function AccountCount() {
  const [text, set] = useState('Loading…')
  useEffect(() => {
    let active = true
    admin.get('overview').then(
      data => { if (active) set(String(data.users)) },
      error => { if (active) set(error.status === 401 ? 'Sign in' : 'Check access') }
    )
    return () => { active = false }
  }, [])
  return <output>{text}</output>
}
export async function suspend(id: string) {
  if (window.confirm('Suspend this account and invalidate its sessions?'))
    await admin.patch('users', { id, disabled: true, confirm: 'CONFIRM' })
}
```

Import [postman.json](postman.json) in a private local Postman workspace. Use an isolated development host as base, adjust Origin and sign in with a development account using the same cookie jar. Never export sessions. Mutation examples intentionally require a confirmation edit.

### Development accounts

For the offline Windows suite, install the Python dependencies and temporary PostgreSQL package described in [TESTING](../../TESTING.md). Run `.venv/Scripts/python scripts/postgres.py --edge`. The isolated runner creates the legacy schema, applies both migrations twice, and provisions two synthetic users and a super administrator. It tests support and platform permissions without reusable passwords. The tests reject non-loopback database hosts.

For a separate interactive environment, use a dedicated empty Neon development database, the legacy 004 single-owner bootstrap and [V3 setup](../V3.md), then edge/saas.sql. Use a separate verified Neon Auth project with email OTP, required verification, sign-up verification mail and session revocation on reset. Configure APP_ORIGIN, AUTH_URL, restricted DATABASE_URL, OWNER_EMAIL and OWNER_ID privately. Use the verified test owner's Neon ID. Start Wrangler with local HTTPS from edge and its own config pointing to your development origin. Do not run Cron against real sources. Sign in as the test owner, enable registration in settings and create two test users with mailboxes you control. Copy the account UUID from GET users and assign support or platform via PATCH roles. Do not reuse production credentials. For isolated UI fixtures run npm run browser:edge from frontend after the edge build.

The generated specification and Postman collection come from edge/contract.mjs. Regenerate after route changes and review client.ts for parity. Keep additive changes within v1. Use a new version for incompatible shapes.