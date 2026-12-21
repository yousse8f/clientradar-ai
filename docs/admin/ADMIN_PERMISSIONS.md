# Administrative authorization

| Permission | Standard user | Support admin | Platform admin | Super admin |
|---|---|---|---|---|
| overview.read | — | ✓ | ✓ | ✓ |
| users.read | — | ✓ | ✓ | ✓ |
| health.read | — | ✓ | ✓ | ✓ |
| users.status | — | — | ✓ | ✓ |
| jobs.write | — | — | ✓ | ✓ |
| settings.write | — | — | ✓ | ✓ |
| logs.read | — | — | ✓ | ✓ |
| roles.write | — | — | — | ✓ |
| audit.read | — | — | — | ✓ |

Wire names are user, support, platform and super. The account's denied array subtracts permissions on every request. All API requests require a login less than 15 minutes old. Role, suspension and permission changes invalidate prior sessions. A support admin can see operational identifiers and counters only. The API has no impersonation or exceptional content access endpoint.

The existing owner maps to a protected super administrator only after both the configured Neon user ID and verified email match. Google shares this identity only through explicit linking. No API can assign the legacy marker. Other super administrators cannot change the owner through account PATCH routes. No administrator may change their own account role, suspension, quotas or permission restrictions. Platform administrators can change standard accounts only. Role assignment and permission limits require roles.write.

Writes log the requested mutation before execution and the applied mutation after success. Audit storage grants SELECT and INSERT to the Worker. The database owner can still modify it. Missing completion records require reconciliation. No admin endpoint returns contact lists, unredacted exception traces, passwords, tokens, mailboxes, drafts, raw requests, private files or CV content.