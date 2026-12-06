# Test plan for the blue modules

## 1. Automated (run before every deploy)
```
npm.cmd test
```
Expect every test to pass. This runs your existing tests plus:
- `server/test/modules.test.js` (23 checks): reserve maths, season dates, weekday pattern, health score and bands, tips, English/Hindi/Kannada key and placeholder parity, routes and nav wiring.
- `server/test/modules-api.test.js` (8 checks): the endpoints both pages read, empty-data vendor, overdue vendor, statement CSV downloads, login required, vendors cannot see each other's data.

Build check (catches JSX mistakes):
```
npm.cmd run build
```

## 2. Manual: log in as demo@vendor.com / demo123
Tick each box on desktop (wide window) and on a phone-width window (press F12, then the phone icon).

### Navigation
- [ ] Sidebar shows both modules with blue icons; the selected one turns blue.
- [ ] Home shows two blue tiles; each opens the right page.
- [ ] On phone width, the tiles are the way in (the tab bar still has 4 tabs).
- [ ] Refreshing /seasonal and /health directly stays on that page.
- [ ] Logged out, opening /seasonal goes to the login page.

### Seasonal Planner and Escrow
- [ ] A "per day" reserve amount shows, and the line under it names a % of average daily net.
- [ ] Slider moves; each due date's bar and "Covered" / "Short ₹…" badge update at once.
- [ ] "Reset to recommended" is disabled until you move the slider, then restores the value.
- [ ] At the recommended amount every due date shows "Covered".
- [ ] Overdue and due-today installments appear in a separate "Pay now" box with their total, and are NOT part of the daily reserve.
- [ ] The recommended daily reserve is a believable share of average daily net (not hundreds of percent).
- [ ] Alerts list the season running this month first, with a "Happening now" badge.
- [ ] The weekly rhythm card names a strongest and a weakest weekday.
- [ ] The note says nothing is held or moved.
- [ ] A new vendor with no loans sees "Nothing due in the next 30 days", no errors.

### Health Assistant and Reports
- [ ] Score ring, label and number agree (70+ Healthy, 40-69 Needs attention, below 40 At risk).
- [ ] Six discipline cards fill in; "Paid on time" matches Planner's late payments %.
- [ ] Assistant shows advice text and up to 4 tips; adding an overdue installment adds the overdue tip.
- [ ] "Download statement (PDF)" opens a print window; choose Save as PDF; the file shows the chosen loan.
- [ ] The loan list starts on an active loan (closed loans are still selectable).
- [ ] Changing the loan in the list changes the PDF's lender.
- [ ] "All loans (CSV)" and "Cash log (CSV)" download and open in Excel with a header row.
- [ ] If the browser blocks pop-ups, an error message appears instead of nothing.
- [ ] A new vendor sees "Not enough data yet" and "No loans yet", no errors.

### Language and theme
- [ ] Profile > Language: Hindi and Kannada change every word on both pages, menu, and Home tiles. Ask a native speaker to read them.
- [ ] Switching language while on a module page updates it without a reload.
- [ ] Dark mode (system or Profile setting): blue stays readable; text on blue buttons is legible.
- [ ] No horizontal scrolling at 360px width.
- [ ] Tab key reaches every button and the slider with a visible focus ring.

### Failure cases
- [ ] Stop the server window, reload a module page: a clear error with "Try again" appears (or a login redirect), not a blank page.
- [ ] Restart the server and press "Try again": the page recovers.
- [ ] Browser console (F12) shows no red errors on either page.

## 3. Before deploying
- [ ] `npm.cmd test` passes and `npm.cmd run build` succeeds.
- [ ] Set `JWT_SECRET` to a long random value (do not use the default).
- [ ] Turso database created and `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` set.
- [ ] Change or delete the demo account in production.
- [ ] After deploying, repeat section 2 on the live URL, on a real phone.
