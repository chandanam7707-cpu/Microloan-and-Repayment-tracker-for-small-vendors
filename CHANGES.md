# What was added

| Feature | Where |
| --- | --- |
| Reminders (overdue + due soon, bell badge, call lender) | `server/services/reminders.js`, `GET /api/reminders`, `client/src/components/ui/RemindersCard.jsx`, `hooks/useReminders.js`, `TopBar`, `Sidebar`, `Dashboard` |
| Late fees | `server/services/fees.js`, `server/db.js` (3 new loan columns, auto-migrated), `server/app.js`, `components/sheets/LateFeeFields.jsx`, `LoanDetail` |
| Lender phone + "By lender" view | `server/app.js`, `pages/Loans.jsx` (`groupByLender`), loan forms |
| Search / filter / sort on Loans | `pages/Loans.jsx` |
| PDF statement + receipts | `client/src/lib/printDoc.js`, `pages/LoanDetail.jsx` |
| English / Kannada / Hindi | `client/src/i18n/*`, `lib/format.js`, every page except Cash and Planner |

Tests added: `server/test/fees.test.js` (logic), `server/test/latefee-api.test.js` (API).
The database upgrades itself on startup; no manual migration needed.

## Blue modules (Seasonal Planner and Escrow, Health Assistant and Reports)
- New pages `/seasonal` and `/health`, blue theme (`client/src/styles/modules.css`), sidebar entries and Home tiles.
- Daily reserve calculator with a separate "Pay now" box for overdue and due-today installments.
- Seasonal market alerts, weekly rhythm, financial health score, repayment discipline indicators, assistant tips and statement downloads.
- English, Hindi and Kannada texts, including the assistant advice sentence.
- Pure logic in `client/src/lib/modules.js`; tests in `server/test/modules.test.js` and `server/test/modules-api.test.js`; manual checklist in `TESTING.md`.
