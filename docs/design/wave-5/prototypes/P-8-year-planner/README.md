# P-8 · New-year planner with writes (wave 5)

| | |
| --- | --- |
| **Status** | Round 4, for owner review: rebaselined against production ([`review-round-4.md`](../../review-round-4.md), [`baseline/`](../../baseline/README.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-8 · New-year planner with writes (wave 5)](https://claude.ai/artifact/PTAKqzDbTY9Luc6M2dzTbX) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-8 · New-year planner with writes One planner for the school year: terms, holidays and breaks, the school week, periods and bells, and the year’s status (Setting up → Open → Closing → Closed). It replaces the old planner (`/settings/school/year`, 5.1k LOC) and keeps the routes `/academics/setup/year` and `/academics/setup/periods`. Gates sprint S4 (live by 2027-03-15; 1 Baishakh 2084 = 14 Apr 2027). **Click through:** School year 2083 → Start 2084 → the 2084 planner → any term, holiday, the school week or Periods and bells → a period → Open 2084. Every write the old planner has is here: create the year (with the PABSON terms and Nepal’s public holidays), add/edit/delete a term and its exam week, add/edit/delete a holiday or break (or add the public holidays), change the school week, add/edit/delete periods and bell sets, open the year (which closes 2083). **Round 4, rebaselined:** production’s School year planner sits beside screens 1 to 3. **One home (S1):** the planner lives under Academics › Setup › School year; Settings › School profile only links to it (P-4), and “School year & terms” leaves the Settings sidebar. **Exam weeks are never labelled as the term (L-20):** production’s calendar shows Term 3’s exam week as “Term 3 · 21 to 30 Poush”. Here terms are bands and exam weeks sit on their own “Exam weeks” row; in lists an exam week reads “Exam week · Third term · 11 to 17 Poush”. The calendar takes its labels from the same rows. **Answers:** D2 (writes move, old planner deleted) · the page title is visible on every width · first data row above the fold at 1280×800 and 820×1180 · tablet and desktop = the existing shell (icon rail or sidebar) with side panels; phone = dock and sheets · one figure per fact (school days come from one ledger, shown once in the summary line) · BS dates first, AD as a hint. Sample school, names and dates are invented; BS month lengths are illustrative.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · School year 2083 (open) · start the next year](boards/y83.png) | title ✓ · row y 180 | title ✓ · row y 234 | title ✓ · row y 226 |
| [2 · Start 2084](boards/new.png) | title ✓ · row y 180 | title ✓ · row y 234 | title ✓ · row y 226 |
| [3 · School year 2084 (setting up)](boards/y84.png) | title ✓ · row y 226 | title ✓ · row y 248 | title ✓ · row y 164 |
| [4 · Edit a term and its exam week](boards/term.png) | title ✓ · row y 226 | title ✓ · row y 248 | title ✓ · row y 164 |
| [5 · Edit a holiday or break](boards/holiday.png) | title ✓ · row y 226 | title ✓ · row y 248 | title ✓ · row y 164 |
| [6 · School week](boards/week.png) | title ✓ · row y 226 | title ✓ · row y 248 | title ✓ · row y 164 |
| [7 · Periods and bells](boards/periods.png) | title ✓ · row y 206 | title ✓ · row y 584 | title ✓ · row y 313 |
| [8 · Edit a period](boards/period.png) | title ✓ · row y 206 | title ✓ · row y 584 | title ✓ · row y 313 |
| [9 · Open 2084](boards/open.png) | title ✓ · row y 226 | title ✓ · row y 248 | title ✓ · row y 164 |

## Today in production, and what changed

Each screen sits beside the matching production board from [`baseline/`](../../baseline/README.md) (captured on the internal-dev test tenant as the organization admin; names masked). L-numbers are the live findings in the baseline README, §3.

| Screen | Today boards | Closes | What changed and why |
| --- | --- | --- | --- |
| 1 · School year 2083 (open) · start the next year | [phone/17-school-year.jpg](../../baseline/phone/17-school-year.jpg), [tablet/09-school-year.jpg](../../baseline/tablet/09-school-year.jpg), [desktop/16-school-year.jpg](../../baseline/desktop/16-school-year.jpg) | – | Production’s School year page lives under Academics › Setup and also under Settings (“School year & terms”), two homes. Proposed: one home here; Settings links to it. |
| 2 · Start 2084 | not captured | – | Not in the baseline: production creates the next year in the old planner. Proposed: one dialog with the PABSON terms and Nepal’s public holidays prefilled. |
| 3 · School year 2084 (setting up) | [phone/18-calendar.jpg](../../baseline/phone/18-calendar.jpg), [tablet/09-school-year.jpg](../../baseline/tablet/09-school-year.jpg), [desktop/17-calendar.jpg](../../baseline/desktop/17-calendar.jpg) | L-20 | Production’s calendar (phone and desktop shown) labels the Term 3 exam week “Term 3 · 21 to 30 Poush”, as if it were the term (L-20). Proposed: the term is a band (Third term, 1 Kartik to 30 Poush) and its exam week sits on the separate Exam weeks row (“Exam week · Third term · 11 to 17 Poush” in lists); the calendar reads its labels from these rows. |

## What each screen answers

- **1 · School year 2083 (open) · start the next year.** **Today: 21 Mangsir 2083.** The open year, read-only dates, the Today line. One row offers the next step: “2084 isn’t set up yet · Start 2084”. No “Open in the old planner” button any more (D2).
- **2 · Start 2084.** One dialog creates the year: dates prefilled from the BS calendar (1 Baishakh to 30 Chaitra 2084), starting with the PABSON four terms and Nepal’s public holidays. The year stays “Setting up”; 2083 is untouched. **Write:** create year + terms + holidays.
- **3 · School year 2084 (setting up).** **The planner.** Title, status and one summary line (school days, terms, days closed), then the 12-month timeline (terms as bands, exam weeks, closures, school days per month). Everything on it is a link to its editor. “Before 2084 opens” lists the four parts with ticks. Primary action: Open 2084 (header button on tablet and desktop, dock pill on phone), turned off until 1 Baishakh 2084.
- **4 · Edit a term and its exam week.** Side panel on tablet and desktop (the planner stays visible); a sheet on the phone, with Delete at its foot. BS dates with the AD day as a hint; the school-day count updates live. **Writes:** add, edit, delete a term; set its exam week.
- **5 · Edit a holiday or break.** Editing the Dashain break: kind, From and To in BS with the AD day as a hint (2 Kartik 2084 = Tue 19 Oct 2027), and who it closes for. The help line says where the 15 closed days fall. “Add Nepal’s public holidays” sits in the list header, not in this panel. **Writes:** add, edit, delete a closure; add the public holidays. Open question on #780: “Some grades” needs grade-scoped closures on the server.
- **6 · School week.** Sun to Fri, Saturday off. Locked while a year is open, so it is set here before 2084 opens. **Write:** school week.
- **7 · Periods and bells.** One concept, not two (#752 ONB-2): bell sets, each a day of periods and breaks. The day bar shows the set at a glance; the table edits it. **Writes:** add, edit, delete a bell set and its periods.
- **8 · Edit a period.** Name, start and end (length shown), kind, and the set it belongs to. Overlaps inside a set are refused on save. The three bell sets are Primary, Upper and Friday (the short day), the same three the checklist and the Academics overview count.
- **9 · Open 2084.** Drawn as on 1 Baishakh 2084: before that day Open 2084 is turned off (“Opens from 1 Baishakh 2084”). The dialog says what opening does (today’s activate rules): 2084 becomes the open year, 2083 closes and can’t reopen, the start and end dates and the school week lock. Typing OPEN 2084 confirms. **Write:** year status. Open question on #780: should the server open the year by itself on 1 Baishakh?
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Years, terms, closures | `usePlannerData`: academic years, grading periods, school calendar | Exists |
| Bell sets and periods | `useBellSchedules`, `useClassPeriods` | Exists |
| Year readiness (4 of 4 ready) | `yearStatus` / `yearFigures` (`plan.ts`), `useYearSetup` | Derivable; there is no single readiness flag |
| Open 2084 from 1 Baishakh | Year create and activate writes | Exists; a scheduled open is a backend ask |

## Calls the docs don't cover (asked on #780)

- **Open on 1 Baishakh by itself?** The prototype keeps “Open 2084” a deliberate action (today’s activate rules: dates lock, 2083 closes, no going back) and recommends 1 Baishakh. Should the server open the year on its first day instead? That needs a scheduled status change on the backend.
- **Closures for some grades.** “Who it closes for: Some grades” needs grade-scoped closures on the server. Until it exists, show “Whole school” only (hide the toggle)?
- **Grades on bell sets.** The boards label sets “Grade 1 to Grade 5” and “Grade 6 to Grade 10”. Today neither source stores grades (BE-CAL-1), so the build would show set names only until it does. Confirm that fallback.
- **Where the planner opens from.** Back reads “‹ Academics” (module setup lives in the module, D1). The phone account sheet keeps a “School year and terms” row that opens the same page. Agreed?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p8 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-8-year-planner && node docs/design/wave-5/prototypes/_build/readme.mjs p8
```

All names, schools, amounts and dates are invented sample data.
