# Meal Management — first-time product tour update

This package updates the existing Cloudflare Worker and D1 database. It does not
recreate a household, import legacy records, or change any roles or credentials.

## Deploy on your Windows computer

1. Extract the ZIP to a new update folder (for example, updates/v6). Keep v5.
2. Open PowerShell. Run Deploy-Update.ps1 using its full, quoted path, as with v5.
3. The script first exports a private SQL backup of the live database.
4. At the migration confirmation, ONLY **0003_user_tutorial.sql** should be pending
   if v5 is already deployed. If 0001 or 0002 appears pending, stop and ask for help.
5. Confirm the new migration, then let the prebuilt Worker deploy.
6. Refresh https://mealmanagement.online. No new environment variables or tokens
   are required. Existing Google sign-in and Super Admin settings are preserved.

The backup SQL contains private data and is not encrypted. Keep it private.

## What users see

- After entering a household, an unfinished account sees a six-step modal tour.
- The background really navigates to Overview, Members, Groceries, Meals, Archive,
  and Settings. The URL follows the same pages using #overview, #members,
  #groceries, #meals, #archive, and #settings. Browser Back/Forward works.
- Next advances; the final button says Get Started. Skip Tutorial at any step
  (or Escape) saves completion and closes the tour.
- Clicking the background does not dismiss it. Keyboard focus stays in the modal.
- The copy follows permissions: Spectators get viewing instructions; Sub-Admins
  are not instructed to promote users or reset months. Only the Main Admin sees
  owner instructions. No access permissions are granted by the tutorial.
- A save failure keeps the overlay open with a retry message; it does not pretend
  the preference was saved. An initial fetch failure offers Try again.
- The tour waits if an expense/member dialog or unsaved meal draft is already open,
  so it does not discard work. It runs after that work is saved or cancelled.

## Persistent state

The additive migration adds users.has_completed_tutorial as a NOT NULL SQLite
boolean (0/1), default 0. All existing users receive it once after this update,
as do newly created accounts. This is an account preference across households,
not a local-storage flag. Both Skip and Get Started set it to 1 through the same
authenticated, same-origin, self-only API. The API cannot reset it or update
another user. A second open device notices completion within 30 seconds while
visible, or on focus. Completed accounts need only one initial preference check.

## Check after deploying

1. Sign in to a household with an account that has not completed the tour.
2. Click through all six steps; verify the actual background pages and headings.
3. Click Get Started; refresh and sign in again. The tour should stay dismissed.
4. With a different account, skip partway through. Refresh to verify dismissal.
5. Verify Spectators still have no data-editing controls, including during the tour.
6. Check on a phone: the modal scrolls on small screens and sits above the bottom
   navigation. The original Made with love credit remains unchanged.
7. Optional: open two devices on the same unfinished account; finish on one and
   focus the other to confirm dismissal sync.

Local validation covers the real API with cookie sessions and SQLite, migration
preservation, default state, CSRF, role access, bans/revocation, cross-account
protection, repeat completion and route/copy mappings. TypeScript, existing SaaS
regressions and the production build also run. Actual phone/browser visual checks
and your live deployment still need the above checks after uploading.

## Rollback

Keep your v5 deployment package and the automatic pre-update database backup.
Redeploying v5 code can disable the tour while retaining the harmless new column;
do not drop the column or restore an older database just to revert the interface.
An older backup must never overwrite newer household records without a reviewed
recovery plan. Source checkpoint: rollback/v5-before-tutorial-2026-10-18.
