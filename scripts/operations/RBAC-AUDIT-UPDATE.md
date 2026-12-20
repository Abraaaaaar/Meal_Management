# Meal Management v7 — database first, then UI and permissions

## 1. Database schema

Apply migrations/0004_household_audit.sql with the deployment script. It adds:

- audit_logs: id, household_id, month, actor_id, actor_label, entity, record_id,
  action, before_json, after_json and created (UTC timestamp).
- An index on household_id, month, id DESC for bounded, paginated reads.
- households.audit_actor_id: transaction-local actor context, cleared before the
  transaction ends. Do not manually populate this column.
- invite_codes.encrypted_code: authenticated AES-GCM ciphertext. Joining still
  validates the existing HMAC hash. Encryption uses the existing invite secret
  and binds each ciphertext to its household; no new secret is required.
- Row-level INSERT/UPDATE/DELETE audit triggers on expenses, deposits, meals,
  members, periods, member snapshots, household accounts and invite metadata.
  No-op updates are omitted. Code values, hashes and encrypted secrets are never
  included in history. Authentication sessions are not household ledger records.

History begins after deployment; older modifications cannot be reconstructed.
Transactions set actor context from server-authenticated user IDs, so edits and
their audit entries succeed or roll back together. System/direct database changes
without actor context are explicitly marked System / unattributed. Do not infer
an actor from the currently signed-in viewer.

Audit entries are immutable through the household API. They remain after ordinary
record deletion and monthly resets. Deleting an entire household from Super Admin
deletes its history too, alongside its other data, after the existing confirmation.
Backups include the new schema and records. History increases stored row counts;
if browser backup reaches its existing size cap, use Backup-Database.ps1.

## 2. Frontend and permissions

See source-changes/ for the exact changed TypeScript/React/CSS files and tests.

- app/footer-links.tsx and app/layout.tsx: Privacy Policy, Support mailto link to
  support.mealmanagement@gmail.com, Credits modal, Terms. The author credit is
  shown exclusively inside the modal, with the requested blue heart.
- app/household-extras.tsx: invite-code panel and read-only Change History.
- app/mealhouse-client.tsx: managers and owners see invites in Settings; only
  owners see account/role controls. All household roles see history in Archive.
- app/api/invite/route.ts: owners/managers can retrieve the active encrypted code.
- app/api/household/route.ts: manager generation is permitted with transactional
  permission rechecks. Revocation, role changes and removals stay owner-only.
- app/api/history/route.ts: membership-authorized, household-scoped, no-store reads;
  newest first, 50 entries per page, stable pagination. Archive defaults to the
  active ledger month. Historical months remain queryable through the API.

Existing hashed-only invite codes still work until expiry/replacement, but cannot
be recovered for display. Generate a replacement to enable persistent viewing.
Never reset the database or share INVITE_CODE_SECRET.

## 3. Deployment

Extract into a new v7 folder. Run Deploy-Update.ps1 with its full quoted path.
It exports a private SQL backup, applies pending migrations, then deploys code.
After v6.2, ONLY 0004_household_audit.sql should be pending. Stop if earlier
migrations appear unexpectedly. No environment-variable changes are needed.
The generated SQL backup is unencrypted; keep it private.

## 4. Verification

Automated checks cover manager generate/view, spectator denial, cross-household
history isolation, exact before/after snapshots for edits/deletions, transaction
rollback on audit failure, encryption household binding, all previous RBAC and
OAuth regressions, backup reconstruction, TypeScript and production build.

After uploading, visually check footer/Credits on phone and desktop; manager invite
access; spectator read-only history; expense and roster changes by named actors;
history Refresh and older-page loading. Browser visual QA was not performed here.
Keep v6.2 and the new pre-update backup for rollback. Reverting code does not remove
the additive schema, but old code cannot supply actor context for its changes.
