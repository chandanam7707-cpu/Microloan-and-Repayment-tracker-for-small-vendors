# Microloan & Repayment Tracker for Small Vendors

React (Vite) + Node/Express + libSQL/SQLite. Runs locally with a file database and on Vercel with a hosted one (Turso).

## Run locally
```
npm install
npm run seed          # demo vendor: demo@vendor.com / demo123
npm run dev:server    # API on :4000
npm run dev:client    # UI on :5173 (proxies /api)
```
Single process: `npm run build && npm start` serves UI + API on :4000.

## Test
`npm test` (schedule math, auth, loans, payments, cash log, activity, dashboard, CSV export, DB migrations, forecast, risk).

## Deploy on Vercel
1. Import the GitHub repo in Vercel. Leave **Root Directory** as the repo root; `vercel.json` sets the build.
2. **Persistent data (recommended):** create a free [Turso](https://turso.tech) database, then in Vercel -> Settings -> Environment Variables add:
   - `TURSO_DATABASE_URL` (e.g. `libsql://your-db.turso.io`)
   - `TURSO_AUTH_TOKEN`
   - `JWT_SECRET` (any long random string)
   - optional `ANTHROPIC_API_KEY` for Claude-written advice
3. Redeploy. Without the Turso variables the site still works, but uses a temporary database that resets
   (demo account `demo@vendor.com` / `demo123` is re-created automatically).

To load the demo vendor into Turso once: `TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... npm run seed`.

## Features
- Loans with auto-generated schedules (flat or reducing-balance; daily/weekly/monthly)
- Payments allocated to the oldest unpaid installment; statuses paid/partial/overdue
- Loan notes, editable lender/notes, schedule preview before creating, progress and end date per loan
- Delete a mistaken payment: remaining payments are re-allocated oldest-installment-first and the loan reopens if unpaid
- Daily income/expense log with charts, edit/search/filter, category breakdown, recent-activity timeline
- Dashboard: paid this month, next due, 14-day sparkline, 30-day income/expense, logging streak
- Profile and password change; CSV export of cash log and repayment schedules
- Affordability forecast: weekday-seasonal projection of net cash vs. cumulative amounts due
- Suggested schedule sized to a share (default 35%) of expected net cash
- **Reminders**: overdue and due-in-3-days installments on the dashboard and a bell badge; tap to call the lender
- **Late fees** per loan (none / flat ₹ per late installment / % of the unpaid installment), shown separately from the balance
- **Lenders**: optional lender phone, and a "By lender" view that groups loans with totals
- **Search, filter and sort** on the Loans page (active / overdue / closed / all)
- **PDF statement and payment receipts** (opens the print dialog; choose "Save as PDF")
- **Languages**: English, Kannada and Hindi (Profile -> Language, or on the login screen)
- **AI feature**: repayment risk score (50% cash coverage, 25% income volatility, 25% past late rate) plus
  plain-language advice. Set `ANTHROPIC_API_KEY` for Claude-written advice (model via `CLAUDE_MODEL`);
  otherwise a rule-based fallback is used.

## API
All routes are under `/api` and need `Authorization: Bearer <token>` except `GET /health`, `POST /auth/register` and `POST /auth/login`.
Errors are `{ "error": "message" }`.

| Area | Endpoints |
| --- | --- |
| Health | `GET /health` |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/me` `{name?, phone?}`, `POST /auth/password` `{current_password, new_password}` (204) |
| Loans | `GET /loans`, `POST /loans` (also `lender_phone`, `late_fee_type` none/flat/percent, `late_fee_value`), `POST /loans/preview` (no write), `GET /loans/:id`, `PATCH /loans/:id` `{lender?, notes?, lender_phone?, late_fee_type?, late_fee_value?}`, `DELETE /loans/:id` |
| Payments | `POST /loans/:id/payments` `{amount, paid_on?, note?}`, `DELETE /loans/:id/payments/:paymentId` -> `{loan}` |
| Cash | `GET /cash?from&to&type&q&limit`, `POST /cash`, `PATCH /cash/:id`, `DELETE /cash/:id`, `GET /cash/summary?days`, `GET /cash/categories?days` |
| Overview | `GET /dashboard`, `GET /activity?limit` |
| Planning | `GET /planner/forecast`, `POST /planner/suggest`, `GET /planner/risk` |
| Reminders | `GET /reminders?days=3` -> `{ overdue[], due_soon[], count, overdue_amount, late_fees_total }` |
| Export | `GET /export/cash.csv`, `GET /export/loans.csv` (one row per installment) |

Existing databases are upgraded automatically on startup (new `notes` / `created_at` columns are added if missing).
The demo seed includes a second active loan with one overdue installment and a closed past loan.

Env: `JWT_SECRET`, `PORT`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `DB_URL` (local override).

## Blue modules
- **Seasonal Planner and Escrow** (`/seasonal`): daily reserve calculator (the daily amount that covers every installment due in the next 30 days, with a slider to test other amounts), plus seasonal market alerts and a weekday rhythm taken from the cash log. Planning only, it does not hold money.
- **Health Assistant and Reports** (`/health`): financial health score, repayment discipline indicators, assistant advice and tips, and bank statement download (PDF per loan, CSV for all loans and the cash log).
Both use existing endpoints (`/planner/forecast`, `/planner/risk`, `/dashboard`, `/loans`, `/export/*`), so no server changes were needed.
