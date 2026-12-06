# P-8 · New-year planner with writes (wave 5)

| | |
| --- | --- |
| **Status** | Draft for owner review (round 2: existing desktop list pages kept). Nothing is built from it until the owner approves. |
| **Canvas** | [P-8 · New-year planner with writes (wave 5)](https://claude.ai/artifact/PTAKqzDbTY9Luc6M2dzTbX) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-8 · New-year planner with writes One planner for the school year: terms, holidays and breaks, the school week, periods and bells, and the year’s status (Setting up → Open → Closing → Closed). It replaces the old planner (`/settings/school/year`, 5.1k LOC) and keeps the routes `/academics/setup/year` and `/academics/setup/periods`. Gates sprint S4 (live by 2027-03-15; 1 Baishakh 2084 = 14 Apr 2027). **Click through:** School year 2083 → Start 2084 → the 2084 planner → any term, holiday, the school week or Periods and bells → a period → Open 2084. Every write the old planner has is here: create the year (with the PABSON terms and Nepal’s public holidays), add/edit/delete a term and its exam week, add/edit/delete a holiday or break (or add the public holidays), change the school week, add/edit/delete periods and bell sets, open the year (which closes 2083). **Answers:** D2 (writes move, old planner deleted) · the page title is visible on every width · first data row above the fold at 1280×800 and 820×1180 · tablet = the phone widened (dock, sheets), desktop = the same page with the sidebar and a side panel · one figure per fact (school days come from one ledger, shown once in the summary line) · BS dates first, AD as a hint. Sample school, names and dates are invented; BS month lengths are illustrative.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · School year 2083 (open) · start the next year](boards/y83.png) | title ✓ · row y 180 | title ✓ · row y 284 | title ✓ · row y 270 |
| [2 · Start 2084](boards/new.png) | title ✓ · row y 180 | title ✓ · row y 284 | title ✓ · row y 270 |
| [3 · School year 2084 (setting up)](boards/y84.png) | title ✓ · row y 226 | title ✓ · row y 216 | title ✓ · row y 208 |
| [4 · Edit a term and its exam week](boards/term.png) | title ✓ · row y 226 | title ✓ · row y 216 | title ✓ · row y 208 |
| [5 · Add a holiday or break](boards/holiday.png) | title ✓ · row y 226 | title ✓ · row y 216 | title ✓ · row y 208 |
| [6 · School week](boards/week.png) | title ✓ · row y 226 | title ✓ · row y 216 | title ✓ · row y 208 |
| [7 · Periods and bells](boards/periods.png) | title ✓ · row y 206 | title ✓ · row y 550 | title ✓ · row y 357 |
| [8 · Edit a period](boards/period.png) | title ✓ · row y 206 | title ✓ · row y 550 | title ✓ · row y 357 |
| [9 · Open 2084](boards/open.png) | title ✓ · row y 226 | title ✓ · row y 216 | title ✓ · row y 208 |

## What each screen answers

- **1 · School year 2083 (open) · start the next year.** **Today: 21 Mangsir 2083.** The open year, read-only dates, the Today line. One row offers the next step: “2084 isn’t set up yet · Start 2084”. No “Open in the old planner” button any more (D2).
- **2 · Start 2084.** One dialog creates the year: dates prefilled from the BS calendar (1 Baishakh to 30 Chaitra 2084), starting with the PABSON four terms and Nepal’s public holidays. The year stays “Setting up”; 2083 is untouched. **Write:** create year + terms + holidays.
- **3 · School year 2084 (setting up).** **The planner.** Title, status and one summary line (school days, terms, days closed), then the 12-month timeline (terms as bands, exam weeks, closures, school days per month). Everything on it is a link to its editor. “Before 2084 opens” lists the four parts with ticks. Primary action: Open 2084 (header button on desktop, dock pill on phone and tablet).
- **4 · Edit a term and its exam week.** Side panel on desktop (the planner stays visible); a sheet on tablet and phone. BS dates with the AD day as a hint; the school-day count updates live. **Writes:** add, edit, delete a term; set its exam week.
- **5 · Add a holiday or break.** Kind (Public holiday, Break, School holiday, Staff day), BS dates, and who it closes for. The public holidays for 2084 can be added in one tap. **Writes:** add, edit, delete a closure; add the public holidays. Open question on #780: “Some grades” needs grade-scoped closures on the server.
- **6 · School week.** Sun to Fri, Saturday off. Locked while a year is open, so it is set here before 2084 opens. **Write:** school week.
- **7 · Periods and bells.** One concept, not two (#752 ONB-2): bell sets, each a day of periods and breaks. The day bar shows the set at a glance; the table edits it. **Writes:** add, edit, delete a bell set and its periods.
- **8 · Edit a period.** Name, start and end (length shown), kind, and the set it belongs to. Overlaps inside a set are refused on save.
- **9 · Open 2084.** Says exactly what opening does (from today’s activate rules): 2084 becomes the open year, 2083 closes and can’t reopen, the year’s dates lock. Recommends 1 Baishakh. **Write:** year status. Open question on #780: should the server open the year by itself on 1 Baishakh?

## Calls the docs don't cover (asked on #780)

- **Open on 1 Baishakh by itself?** The prototype keeps “Open 2084” a deliberate action (today’s activate rules: dates lock, 2083 closes, no going back) and recommends 1 Baishakh. Should the server open the year on its first day instead? That needs a scheduled status change on the backend.
- **Closures for some grades.** “Who it closes for: Some grades” needs grade-scoped closures on the server. Until it exists, show “Whole school” only (hide the toggle)?
- **Grades on bell sets.** The boards label sets “Nursery to Grade 5” and “Grade 6 to Grade 10”. Today neither source stores grades (BE-CAL-1), so the build would show set names only until it does. Confirm that fallback.
- **Where the planner opens from.** Back reads “‹ Academics” (module setup lives in the module, D1). The phone account sheet keeps a “School year and terms” row that opens the same page. Agreed?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p8 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-8-year-planner && node docs/design/wave-5/prototypes/_build/readme.mjs p8
```

All names, schools, amounts and dates are invented sample data.
