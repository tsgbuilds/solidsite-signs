# SolidSite Signs lead desk — November 28, 2026

Built on production main dba112d, in branch codex/signs-lead-dashboard. Local source: /Users/erik/Master/solidsite-signs-admin-2026-11-28.

## Use

Open `/admin` or select **Team login** in any marketing page footer. The dashboard lists existing and new website inquiries from the same `/data/quotes.sqlite` database. Search by contact, company, location, project details or reference. Track New → Contacted → Quoted → Booked → Completed; Lost, Spam and Test are also available. Spam and Test are hidden by default and excluded from summary counts. Historical QA records are not automatically classified: mark them Test after checking their brief.

Select an inquiry to read its brief and campaign source, click its email/phone link, add internal notes and set a follow-up date. Due dates use America/Chicago. Save changes explicitly; concurrent edits are rejected rather than silently overwriting another session. CSV exports contain all records, including Spam/Test. Exports are private customer records and must not be committed or shared publicly.

This is an intake/follow-up dashboard. Changing status does not send a proposal, book a vendor, send email or charge a customer. Email links open the user's mail application. Automatic email alerts remain unconfigured.

## Release configuration

- Existing Railway project: lucid-smile / ab665d29-d4fd-49ac-842d-cf57d5e38ff8.
- Service: solidsite-signs / cd94158d-1ad4-481f-ac4c-b930ac911f64.
- Production environment: c43297ac-8b38-408b-98cb-702160fe799e.
- Preserve DATA_DIR=/data, SITE_URL=https://solidsitesigns.com and all current settings.
- Set ADMIN_EMAIL and ADMIN_PASSWORD_HASH using the user-approved login. The chosen password has already been hashed into the ignored, mode-0600 local file `artifacts/admin-env.json`. Do not commit or print that file.
- `node scripts/hash-admin-password.mjs` accepts a replacement password on stdin and returns a salted scrypt hash when future changes are authorized.
- On first dashboard startup, the app creates a consistent `VACUUM INTO` backup at `/data/quotes-before-admin-v1.sqlite` before adding columns; permissions are 0600. Existing backups are never overwritten. A backup failure stops the migration. Remote shell access is not configured on this Railway account, so the verified migration owns this backup step.
- Deploy this branch's reviewed commit to main through the existing Railway integration. On first start, the app adds notes, follow_up and revision columns; existing payloads and idempotency keys remain intact.
- Verify the live login, read existing leads, logout, and anonymous API denial. Avoid submitting a synthetic production lead.
- Rollback: redeploy dba112d if needed. Added columns are compatible with the prior reader, so retained lead edits can be recovered on re-release.

## Security and operations

Credentials are configured server-side; neither the email nor the hash appears in public assets. Sessions use random tokens, server-side token hashes, HttpOnly/SameSite=Strict cookies, Secure/__Host cookies on HTTPS, 12-hour expiry and logout invalidation. Sessions are memory-only and expire on service restart; use the existing single application instance. Login attempts are throttled to eight per 15-minute window per server-observed connection IP; this deliberately does not trust unverified forwarding headers. On shared proxy infrastructure, that may group users into a single bucket. Admin mutations require the configured origin and a custom header. Responses are no-store and noindex; the dashboard has no analytics scripts. CSV formula prefixes are escaped. The existing bearer-token read-only integration keeps its previous response shape.

## Validation

46 tests pass, including migration from the old schema, authentication, brute-force throttling, HTTPS cookie attributes, expiry/logout, cross-origin rejection, edit validation, optimistic concurrency, persistence after restart, CSV safety and existing public form/catalog/SEO/conversion tests. Syntax checks pass. TSG Chrome checked the requested login, a demo lead update and persisted values after refresh. The 390px phone viewport has no horizontal overflow. Local preview contains a clearly labeled demo record in a temporary database, with no production lead changes.

Status: publication authorized and source pushed to main; login configured in Railway. Deployment blocked by the workspace’s unpaid subscription. The active site is still dba112d, so neither migration nor the dashboard is live. See STUDIO-REDESIGN.md for the combined release.
