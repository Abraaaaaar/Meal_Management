# Meal Management — Super Admin activation

The platform panel lives at https://mealmanagement.online/super-admin.
This release is for the existing Cloudflare Worker <your-worker-name> and D1 database
<your-d1-database-id>. It does not publish through the old Sites host.

## 1. Deploy with a fresh backup and the additive migration

Extract Meal-Management-super-admin-update.zip into a NEW v5 folder.
Use PowerShell to run the full quoted path to Deploy-Update.ps1, for example:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "YOUR-EXTRACTED-FOLDER\Deploy-Update.ps1"
```

The script exports a full SQL backup, applies pending D1 migrations, then uploads
code. The only new migration is 0002_super_admin.sql. Existing 0001_saas.sql should
already be marked applied. Do not re-import legacy data or recreate the database.
Review each Wrangler confirmation. Stop and ask for help if 0001 is unexpectedly
shown as pending. If backup or migration fails, deployment stops.

Migration 0002 adds platform_bans, platform_audit, and supporting indexes. It does
not delete or modify existing household records. If code deployment fails after
the migration, the old app can continue using this additive schema.

## 2. Configure the master Google identity (required)

Open Cloudflare > Workers & Pages > <your-worker-name> > Settings >
Runtime variables and secrets > Production > Add variable.

| Name | Type | Value |
| --- | --- | --- |
| SUPER_ADMIN_EMAILS | Secret (recommended) | Your exact master Google sign-in email |
| CLOUDFLARE_API_TOKEN | Secret | A scoped, read-only Cloudflare Analytics token |
| CLOUDFLARE_ZONE_ID | Text | The 32-character Zone ID for mealmanagement.online |

The Cloudflare fields are optional; leave them unset until you are ready to
connect monitoring. They are not needed for accounts, households, backups or bans.
The master email is required. Blank or malformed allowlists deny all access.

Use your EXISTING trusted Google account as master. The public support address
and the master login do not need to be the same. A Cloudflare/Google Cloud project
role or a household Main Admin role does NOT grant this panel's access.
To allow multiple trusted developer accounts, comma-separate exact emails (max 10).
Avoid adding shared support accounts unless you intend them to have full access.
Master Google accounts should have two-step verification enabled.

Click Save/Deploy after adding variables. Keep APP_ORIGIN, Google secrets and
INVITE_CODE_SECRET unchanged. Secrets remain on the server, never in the client
bundle, query string, or source repository. Never paste API tokens in chat.

Sign into mealmanagement.online with the configured Google account, then manually
open /super-admin. There is no public navigation link to the panel.
Anonymous visitors return to the normal login page. Authenticated non-masters
see Access denied. Every admin API also returns 401/403 independently of the UI.

The package uses keep_vars=true, so dashboard environment variables are preserved
on future CLI deployments. Do not add private master emails or tokens to client
code or PUBLIC/NEXT_PUBLIC variables. Environment examples are in .dev.vars.example
in the source repository, not bundled with live credentials.

## 3. Connect Cloudflare monitoring (optional)

Use Cloudflare's API Tokens screen to create a CUSTOM read-only Analytics token.
Grant Account > Account Analytics > Read for the account hosting this app and,
where the token UI offers it for zone datasets, Zone > Analytics > Read limited
to mealmanagement.online. Restrict resources to your account and this zone;
no DNS Edit, Workers Edit, billing, database-write or Global API Key is needed.
Do not set a client-IP restriction tied to your home address: the Worker makes
the server-side API requests. Pick an expiry and rotate the token when needed.

Copy the domain's Zone ID from Cloudflare > Domains > mealmanagement.online >
Overview (API section). This is NOT the D1 UUID or Cloudflare Account ID.
Save the token as CLOUDFLARE_API_TOKEN and Zone ID as CLOUDFLARE_ZONE_ID, then deploy
these environment changes. Reload Infrastructure in the panel.

The integration reads GraphQL httpRequestsAdaptiveGroups (traffic and cache HIT)
and firewallEventsAdaptiveGroups (security actions). It shows a rolling 24-hour
window for the zone, not a quota gauge for Workers/D1. Data can be sampled/delayed;
dataset access depends on your plan/token. It caches results for 60 seconds per
server instance AFTER authorization. Failed/unsupported datasets show Unavailable,
not zero. An unconfigured connection is clearly marked. Actual provider access
must be verified after activation; tests use mocked responses, not your token.

Official references:
https://developers.cloudflare.com/analytics/graphql-api/getting-started/authentication/api-token-auth/
https://github.com/cloudflare/skills/blob/main/skills/cloudflare/references/graphql-api/patterns.md

## Dashboard definitions and controls

- Total sign-ups: all currently registered accounts, including banned accounts.
- Active users: unique accounts with an unexpired login session; sessions last up
  to seven days. This is NOT an online-now or last-seen metric.
- New users today: since midnight in Asia/Dhaka, not midnight UTC.
- Households created: currently stored households plus deletions recorded by this
  panel. Historical deletions performed outside the panel are not counted.
- Active households: have an active member with a valid, non-banned session.
- Refresh: 30 seconds while visible; Infrastructure 60 seconds. Lists are searched
  and paginated 25 at a time. Dates use Bangladesh time.
- Schema: read-only application schema, including indexes. No raw SQL console.

Ban/unban requires typing the account email and a reason. Ban blocks login across
all households, revokes all sessions, and preserves stored financial data. Unban
requires a fresh Google login. Configured master accounts cannot be banned.
Banning a household owner does not transfer ownership to someone else.

Household deletion requires its exact name, a backup acknowledgment and a revision
check. It atomically deletes that household's ledger, archives, member profiles,
legacy claims, invite codes and memberships. Registered accounts remain. Sessions
pointing at it are cleared. Other households and their records are not deleted.
This action is permanent through the UI. Take and safely store a fresh backup first.
Audit records retain the actor, target, reason/details and time; there is no delete
or edit audit action in the panel. The operator can still access the database via
Cloudflare, so this is not an externally immutable audit log.

## Private backup and verification

Choose Private backups > Generate Private Backup. Enter and repeat a passphrase
of at least 16 characters. The browser POSTs an authenticated, same-origin export
request, receives the application snapshot via HTTPS, encrypts it locally, then
downloads .encrypted.json. It does not send the passphrase to the server.
Encryption: AES-256-GCM with random 12-byte IV; PBKDF2-SHA256 with a random 16-byte
salt and 600,000 iterations. Keep the passphrase separately in a password manager.

The snapshot includes ALL application tables, including sessions, OAuth state,
legacy claims, bans and audit records, plus SQL schema definitions. Cloudflare/SQLite
internal tables and infrastructure secrets are excluded. Data rows are read in a
single D1 batch transaction. The operator's browser can see decrypted data during
this authorized operation. It is never intentionally written to browser storage.

Browser export limits: 25,000 total rows, 22 application tables, 12 MB serialized
JSON. These keep the operation within Worker request/memory/subrequest budgets.
No partial backup is downloaded. Use Backup-Database.ps1 for larger/full SQL exports.
Two browser exports per minute per master account are allowed.

Decrypt and verify opens an encrypted file locally and downloads its decrypted
JSON. This file is PRIVATE AND UNENCRYPTED. Verification checks the file/passphrase;
it is not a live restore and makes no database writes. Automatic live restore is
intentionally absent. For recovery, restore to a SEPARATE database and validate
schema, row counts, money totals and foreign keys before considering any cutover.
A complete encrypted backup was decrypted and reconstructed in a separate SQLite
fixture during testing. A real production restore has not been rehearsed yet.

## Activation checks

1. Master account opens the panel; a different household owner and spectator
   cannot open any global view, infrastructure endpoint, or backup endpoint.
2. Verify counters and paginated accounts/households against Cloudflare D1.
3. Export an encrypted backup. Verify it with the correct passphrase and confirm
   the wrong passphrase fails. Store the file and key separately.
4. If you need to exercise deletion/ban, use disposable TEST data only; verify your
   real household and accounts stay intact. Never delete live data just to test.
5. Confirm ordinary meals/deposits and 30-second household syncing still work.
6. Confirm Cloudflare data after configuring your token; any error state is visible.

## Validation and deployment limits

Automated tests cover default deny, malformed allowlists, real cookie-based auth,
all admin endpoints, cross-origin/CSRF rejection, household-role separation,
ban/session revocation and rejected Google re-login, master account protection,
revision-safe transactional household deletion and foreign keys, audit logging,
complete backup reconstruction, authenticated encryption/tampering/wrong password,
and mocked Cloudflare errors, caching and no token disclosure. The existing SaaS,
Google token, and meal-rate test suites also pass. TypeScript and production build
pass; the standalone package is checked with Wrangler deploy --dry-run.

Browser visual QA, live migrations, provider analytics access and real Google
master-account activation cannot be completed from the build environment. The user
must run the script using their authenticated Cloudflare session, then configure
and check the master identity. The ZIP is prepared, not already deployed.

Rollback: preserve the pre-update SQL backup and previous deployment. The migration
is additive; a code rollback does not rewind data. Older code does NOT enforce the
new platform bans, so review security implications before using an old deployment.
Do not drop the new tables or import SQL over the live database casually.
