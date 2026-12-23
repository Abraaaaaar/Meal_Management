# Meal Management

[![Live App](https://img.shields.io/badge/Live%20App-mealmanagement.online-10b981?style=flat-square)](https://mealmanagement.online)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat-square)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16%20%2B%20React%2019-0ea5e9?style=flat-square)](https://nextjs.org/)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-f38020?style=flat-square)](https://developers.cloudflare.com/workers/)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748b?style=flat-square)](./LICENSE)

**Shared living, thoughtfully organized — groceries, member deposits, daily meals, and monthly settlements in one mobile-first workspace.**

> **Live Application:** Meal Management is deployed and ready for immediate use at **[https://mealmanagement.online](https://mealmanagement.online)**. Sign in with Google to create a private household workspace or join an existing one with an invite code.

Meal Management is a multi-tenant web application built for university students in hostels, bachelors sharing flats, and young professionals in shared apartments. Instead of juggling error-prone spreadsheets and group-chat receipts, roommates log daily lunch/dinner counts, grocery purchases, and cash deposits in one shared ledger that automatically computes the live meal rate and each member's end-of-month settlement in BDT (`৳`).

## Problem Statement

Shared hostels and roommate households typically track monthly food expenses using ad-hoc tools that break down quickly:

- **Spreadsheets & paper ledgers:** One person manually tallies daily meals and grocery slips at month-end, leading to calculation mistakes, version conflicts, and zero transparency during the month.
- **Group chats:** Grocery amounts and deposit messages get buried in chat threads, making it hard to verify who paid what or when a number was edited.
- **No access boundaries:** Sharing a single editable sheet lets anyone accidentally overwrite historical records, with no audit trail of who changed an expense or meal count.

## Solution Overview

- **Isolated Household Workspaces:** Every hostel or shared flat operates in its own tenant-isolated workspace with Google Sign-In (`openid`, `email`, `profile` only) and expiring invite codes.
- **Role-Based Access Control (RBAC):** Clear separation between **Main Admin** (`owner`), **Sub-Admin** (`manager`), and **Spectator** (`spectator`) roles, enforced across both the UI and server-side database transactions.
- **Automated Financial Math & Trend Analytics:** Real-time calculation of Available Balance, Current Meal Rate, and individual refunds/dues, plus an interactive **Comparative Graph Modal** (powered by Recharts) comparing the active month against the previous month.
- **Monthly Archives & Immutable Audit Trail:** Protected **Reset for New Month** workflow that archives past periods while preserving member profiles, backed by SQLite trigger-based `audit_logs` capturing exact before/after JSON snapshots.
- **Interactive Onboarding & Platform Operations:** A persistent 6-step, role-aware product tour with dual card/navigation spotlighting, and a restricted `/super-admin` dashboard for platform monitoring, bans, and client-side AES-256-GCM encrypted backups.

## Core Features

### Household & Access Control (RBAC)
- **Google OAuth Sign-In:** Passwordless authentication requesting only basic identity scopes (`openid`, `email`, `profile`), backed by 7-day HTTP-only session cookies.
- **Three-Tier Roles:**
  - **Main Admin (`owner`):** Full control over expenses, meals, deposits, internal member profiles, authenticated user roles, profile linking, invite generation/revocation, account removal, and monthly resets.
  - **Sub-Admin (`manager`):** Manages daily operations (groceries, expenses, meal roster, deposits, internal member profiles) and can generate, view, and copy the active Household Invite Code. Cannot change user roles or remove authenticated users.
  - **Spectator (`spectator`):** Strictly read-only access to Overview, Members, Groceries, Meals, Archive, and Change History; all mutation controls are hidden in the UI and rejected by the API.
- **Encrypted Invite Codes:** Invite codes are validated via HMAC hashes and stored with household-bound AES-GCM ciphertext (`lib/invite-secret.ts`) so admins can view and copy active codes without exposing raw secrets in logs.

### Daily Meal Tracking & Shared Ledger
- **Member Profiles & Deposits:** Manage internal household member profiles (tracking name, total deposited money, and total monthly meals) and log cash deposits via the prominent **Log Deposit** action.
- **Grocery & Expense Logging:** Record itemized shopping trips (`Date`, `Item Name`, `Quantity`, `Total Price`) in a scrollable history list; each entry immediately updates Available Balance and the live meal rate.
- **Daily Meal Roster:** Select any date, toggle **Lunch** (`0`/`1`) and **Dinner** (`0`/`1`) checkboxes per member, and save to update monthly tallies with optimistic revision checks.

### Automated Meal-Rate & Settlement Calculations
All household totals update in real time in BDT (`৳`) using three core formulas (`lib/meal-rate.ts`):

$$\text{Available Balance} = \sum \text{Member Deposits} - \sum \text{Grocery Expenses}$$

$$\text{Current Meal Rate} = \frac{\sum \text{Grocery Expenses}}{\sum \text{Meals Taken by Everyone}}$$

$$\text{Member Settlement} = \text{Member Deposit} - (\text{Member Meals} \times \text{Current Meal Rate})$$

- **Positive settlement:** Member **gets a refund** (highlighted in **green**).
- **Negative settlement:** Member **owes money** (highlighted in **red**).
- **Comparative Graph Modal:** Tapping the **Current Meal Rate** card opens a trajectory chart comparing the current month against the previous archived month with a summary callout and percentage delta (e.g., downward green arrow when the rate drops). In **Month 1** (when no prior month exists), the trend arrow is automatically hidden.
- **30-Second Background Sync:** Open sessions stay synchronized across devices without manual reloads.

### Monthly Archives & Change History
- **Reset for New Month:** Confirmation-guarded rollover that archives the completed period's ledger and resets active meal counts and expenses to zero while keeping member profiles intact (`member_snapshots` preserves historical names).
- **Immutable Row-Level Audit Log:** SQLite `INSERT`/`UPDATE`/`DELETE` triggers (`migrations/0004_household_audit.sql`) automatically record actor identity (`user_id`), entity, action, UTC timestamp, and `before_json` / `after_json` snapshots across ledger and membership tables. Deleted records remain visible in **Archive -> Change History**.

### Onboarding & Platform Administration
- **6-Step Interactive Tour:** Guides first-time accounts through `#overview`, `#members`, `#groceries`, `#meals`, `#archive`, and `#settings`, highlighting both the target card and active navigation item across desktop and mobile. Copy adapts to the user's role, and completion persists server-side on `users.has_completed_tutorial`.
- **Restricted Super Admin Dashboard (`/super-admin`):** Allowlist-gated operator panel (`SUPER_ADMIN_EMAILS`) featuring account/household search, ban/session revocation, transactional household deletion, optional Cloudflare GraphQL Analytics (24-hour traffic, cache HIT, and firewall events), and client-side AES-256-GCM / PBKDF2-SHA256 encrypted JSON database backups.

## Screenshots & UI Preview

Live production interface: **[https://mealmanagement.online](https://mealmanagement.online)**

| View | Preview |
| :--- | :--- |
| **Project Overview** | ![Project Overview](./docs/assets/overview.png) |

## Core User Flows

### Main Admin (Owner) Flow
1. **Sign In & Create Household:** Authenticate with Google at `https://mealmanagement.online`, create a household workspace, and link your account to your member profile.
2. **Invite Roommates:** Open **Settings** to generate a 7-day invite code and share it with housemates.
3. **Assign Roles:** Promote trusted roommates to **Sub-Admin** to help log daily entries, or keep members as **Spectators** for transparent read-only visibility.
4. **Track & Settle Monthly:** Log deposits, groceries, and daily meals throughout the month, compare rates via the **Current Meal Rate** graph modal, and run **Reset for New Month** to archive the period at month-end.

### Sub-Admin (Manager) & Spectator Flow
1. **Join via Invite Code:** Sign in with Google and enter the household invite code on `/onboarding`.
2. **Complete Role-Aware Tour:** Follow the 6-step product tour tailored to your permissions (or skip anytime).
3. **Collaborate or Monitor:** Sub-Admins log daily meals, groceries, deposits, and manage active invite codes; Spectators verify live balances, refund/due status, comparative graphs, archived months, and Change History.

### Platform Operator (Super Admin) Flow
1. **Allowlist Access:** Sign in with a Google account listed in `SUPER_ADMIN_EMAILS` and navigate directly to `/super-admin` (blank or malformed allowlists deny all access).
2. **Monitor & Moderate:** Review sign-up/session metrics, inspect optional Cloudflare zone analytics, ban abusive accounts, or execute revision-checked household deletions.
3. **Encrypted Backups:** Export a full application snapshot encrypted locally in the browser (AES-256-GCM, PBKDF2-SHA256 with 600,000 iterations) and verify decryption locally without sending the passphrase to the server.

## System Architecture

### Chosen Tech Stack & Justification
- **Frontend — Next.js 16 (App Router), React 19, TypeScript 5.9, Tailwind CSS 4 & Recharts:** Mobile-first workspace built with Radix/shadcn UI primitives, Lucide icons, Sonner toasts, and interactive meal-rate trajectory charts.
- **Build & Edge Runtime — `vinext` + Vite 8 + Cloudflare Workers (`nodejs_compat`):** Compiles Next.js App Router routes into an edge-ready Cloudflare Worker with strict same-origin CSRF checks and server-side secret isolation.
- **Database — Cloudflare D1 (SQLite) + Drizzle ORM:** Relational schema with composite foreign keys (`(household_id, id)`), partial unique indexes (`one_owner`), transactional batch commits, and SQLite row-level audit triggers.
- **Authentication & Cryptography — Google OAuth (OIDC) + Web Crypto API:** Standard Google identity sign-in paired with HMAC invite hashing, household-bound AES-GCM invite encryption, and client-side PBKDF2 + AES-256-GCM backup encryption.

### High-Level Architecture Diagram

```mermaid
flowchart LR
    subgraph Client["Mobile-First Web Client (React 19 + TypeScript)"]
        UI["Workspace UI\n(#overview, #members, #groceries,\n#meals, #archive, #settings)"]
        TOUR["6-Step Role-Aware\nProduct Tour"]
        ADMINUI["Restricted Super Admin\n(/super-admin + Client AES-256-GCM)"]
    end

    subgraph Edge["Cloudflare Worker (Next.js 16 via vinext + Vite 8)"]
        AUTH["Google OAuth & 7-Day\nHTTP-Only Sessions"]
        API["Household APIs\n(/api/ledger, /api/household,\n/api/invite, /api/history, /api/onboarding)"]
        SAPI["Super Admin API\n(/api/super-admin)"]
        GUARD["RBAC + Same-Origin CSRF +\nOptimistic Revision Guard"]
        API --> GUARD
        SAPI --> GUARD
    end

    subgraph Infra["Cloudflare & External Services"]
        D1[("Cloudflare D1 (SQLite)\nMulti-Tenant Tables +\nRow-Level Audit Triggers")]
        GOOG["Google OAuth 2.0\n(openid, email, profile)"]
        CFAPI["Cloudflare GraphQL\nAnalytics API (Optional)"]
    end

    UI <-->|"HTTPS + Session Cookie"| API
    TOUR <-->|"HTTPS"| API
    ADMINUI <-->|"HTTPS + Allowlist Gate"| SAPI
    AUTH <-->|"OIDC PKCE/Nonce"| GOOG
    GUARD <-->|"D1 Batch Transactions"| D1
    SAPI -.->|"Read-Only 24h Metrics"| CFAPI
```

### Database Schema Overview
Ordered D1 SQL migrations live in `migrations/`:
- **`0001_saas.sql`:** Core multi-tenant tables (`users`, `households`, `periods`, `members`, `household_users`, `deposits`, `expenses`, `meals`, `member_snapshots`, `sessions`, `oauth_states`, `invite_codes`, `rate_limits`, `legacy_claims`) with composite tenant foreign keys and a partial unique index enforcing one active owner per household.
- **`0002_super_admin.sql`:** Adds `platform_bans`, `platform_audit`, and session/user indexes.
- **`0003_user_tutorial.sql`:** Adds `users.has_completed_tutorial` (`0`/`1`) for cross-device tour persistence.
- **`0004_household_audit.sql`:** Adds `audit_logs`, `households.audit_actor_id`, `invite_codes.encrypted_code`, and row-level SQLite triggers for automatic, transaction-coupled change tracking.

## Real-World Challenges & Pragmatic Solutions

**1. Multi-Tenant Data Isolation**
- *Why it is a challenge:* In a shared SQLite database, a single missing `WHERE household_id = ?` clause can leak another household's financial records.
- *How Meal Management solves it:* Composite foreign keys (`(household_id, id)`) enforce tenant boundaries at the database layer, while household API queries scope every read/write to the authenticated session's active `household_id`.

**2. Concurrent Edits & Stale Permissions**
- *Why it is a challenge:* Two admins editing the same month's ledger—or an owner revoking a Sub-Admin's access mid-request—can cause lost updates or unauthorized writes.
- *How Meal Management solves it:* `lib/household.ts` uses optimistic concurrency (`households.revision`) and a transaction-scoped `write_token` inside `db.batch()`, atomically re-verifying active membership, role, and non-banned status before applying any mutation.

**3. Reliable Change History Without Application Drift**
- *Why it is a challenge:* Manually writing audit rows in every API handler is easy to forget and can fall out of sync with actual table mutations.
- *How Meal Management solves it:* `0004_household_audit.sql` attaches SQLite `INSERT`/`UPDATE`/`DELETE` triggers directly to ledger and membership tables, reading transaction-local `households.audit_actor_id` so mutations and audit logs succeed or roll back together—preserving deleted records in history.

**4. Persistent Invite Viewing Without Storing Plaintext Codes**
- *Why it is a challenge:* Hash-only invite codes cannot be shown again to admins after creation, while plaintext storage increases database exposure risk.
- *How Meal Management solves it:* Joins validate the HMAC hash, while `lib/invite-secret.ts` stores an authenticated AES-GCM ciphertext bound to the `household_id` using `INVITE_CODE_SECRET`—never exposing code values or hashes in `audit_logs`.

**5. Full-Database Backups & Free-Tier Operational Limits**
- *Why it is a challenge:* Cloudflare Workers Free (100,000 requests/day), D1 Free (5M reads/day, 100k writes/day), and Observability Free (0.5 GB logs/day with 7-day retention) impose strict resource caps, and log retention is not a database backup.
- *How Meal Management solves it:* Browser-initiated Super Admin backups enforce bounded export caps (25,000 rows / 12 MB JSON) and encrypt snapshots client-side with AES-256-GCM + PBKDF2-SHA256 (600,000 iterations) so passphrases never leave the browser.

## Repository Structure

```text
mealmanagement/
├── app/                   # Next.js 16 App Router pages, client workspace & API routes
├── components/ui/         # Radix / shadcn UI component primitives
├── db/                    # Cloudflare D1 binding & Drizzle schema
├── docs/                  # Operations runbooks (Super Admin, Tour, RBAC/Audit) & assets
├── drizzle/               # Drizzle-generated SQL snapshots & metadata
├── hooks/                 # Custom React hooks (use-mobile)
├── lib/                   # RBAC transaction guards, meal-rate math, AES-GCM invite crypto & tour logic
├── migrations/            # Ordered Cloudflare D1 SQL migrations (0001–0004)
├── public/                # Static SVG assets
├── scripts/               # Build, framework runner & operational helper scripts
├── tests/                 # Automated Node.js test suites (meal-rate, rbac, saas, super-admin, tutorial)
├── .dev.vars.example      # Local Wrangler secrets template
├── .env.example           # Environment variable reference
├── .gitignore             # Excludes secrets, SQL dumps, .wrangler, dist & node_modules
├── LICENSE                # MIT License
├── package.json           # Dependencies & pnpm/npm scripts
├── tsconfig.json          # TypeScript configuration
├── vite.config.ts         # Vite + Cloudflare Workers / vinext build config
└── wrangler.example.json  # Sanitized Cloudflare Workers + D1 config template
```

## Local Setup & Deployment

### Prerequisites
- **Node.js >= 22.13.0** and **pnpm** (`pnpm@11.25.0`, or `npm`)
- **Cloudflare account & Wrangler CLI** (`wrangler@4.92.0`)
- **Google Cloud OAuth 2.0 Web Client** with an authorized redirect URI matching your `APP_ORIGIN`

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/Abraaaaaar/Meal_Management.git
cd Meal_Management
pnpm install
```

### 2. Configure Environment & Wrangler
```bash
cp .dev.vars.example .dev.vars
cp wrangler.example.json wrangler.json
```

Fill in `.dev.vars` with `APP_ORIGIN` (no trailing `/`), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, a 32+ character `INVITE_CODE_SECRET`, and your `SUPER_ADMIN_EMAILS` allowlist. Update `wrangler.json` with your Cloudflare Worker name, D1 `database_name`, and `database_id`.

### 3. Apply D1 Database Migrations Locally
```bash
npx wrangler d1 migrations apply <your-d1-database-name> --local --config wrangler.json
```

### 4. Run Automated Tests & Linting
```bash
node --test tests/meal-rate.test.mjs tests/rbac.test.mjs tests/saas.test.mjs tests/super-admin.test.mjs tests/tutorial.test.mjs
pnpm run lint
```

### 5. Run Locally & Deploy to Cloudflare Workers
```bash
# Start local development server
pnpm run dev

# Build and run local Wrangler preview
pnpm run build
pnpm run start

# Deploy to Cloudflare Workers (after applying remote D1 migrations)
npx wrangler login
npx wrangler d1 migrations apply <your-d1-database-name> --remote --config wrangler.json
npx wrangler deploy --config wrangler.json
```

## Roadmap & Contributing

- **Planned Enhancements:** Exportable monthly PDF/CSV settlement statements, multi-currency household settings, automated daily meal-cutoff reminders, and rehearsed point-in-time D1 restore tooling.
- **Contributing:** Bug reports and pull requests are welcome. Please run `node --test tests/*.test.mjs` and `pnpm run lint` before opening a PR.

## License

This project is licensed under the **Private License** — see the [LICENSE](./LICENSE) file for details.
