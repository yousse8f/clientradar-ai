# Gmail draft authorization

ClientRadar can create a Gmail draft with a DOCX generated from the approved resume's exact confirmed facts. The user must approve the saved email revision, resume and published recipient, and must send from Gmail. There is no application endpoint that sends.

Production keeps its existing authorization mode. The draft action stays disabled unless the release owner enables `GMAIL_COMPOSE_APPROVED` and the user grants `gmail.compose` with the configured Google client. Existing metadata grants remain metadata-only. `gmail.send` is not requested. Google includes send capability in `gmail.compose` even though ClientRadar only uses the draft endpoint. [Gmail OAuth scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) · [Draft creation method](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.drafts/create)

Before enabling production, review the configured Google Cloud project's consent screen, verified domains, privacy disclosures, test users and restricted-scope verification requirements. Restricted Gmail data handled on a server may require a security assessment unless Google grants an exception. Use a separate authorized mailbox for acceptance. [Google restricted-scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)

Scope and tenant authorization are checked server-side. The operation reserves one key per tenant, opportunity, saved email revision, approved resume version and recipient. If a provider response is lost, ClientRadar asks the user to check Drafts rather than creating a second draft automatically. A Gmail draft ID is evidence of draft creation, not evidence of sending or reply. Provider-confirmed activity and reply tracking require separate authorization and are still unavailable.

The manual Gmail compose and resume download paths are available without an expanded grant.
