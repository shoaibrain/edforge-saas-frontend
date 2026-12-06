# P-3 · Module overviews (wave 5)

| | |
| --- | --- |
| **Status** | Draft for owner review (round 2: existing desktop list pages kept). Nothing is built from it until the owner approves. |
| **Canvas** | [P-3 · Module overviews (wave 5)](https://claude.ai/artifact/Ws9zbh2xTxLtCmYvfP4fNb) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-3 · Module overviews Each module opens on one overview, the same page on every width: large title, the module’s figures, what needs you, then the module’s own setup. Every figure appears once, with the same number Today and the lists show (L-1…L-4). **Finance:** one “Owed” figure, NPR 1.85 crore, defined once as open invoices plus previous dues, and split into Not due yet (1.52 crore) and Overdue (32.6 lakh), which add up to it (L-1, “New: owed”). “Paid so far this year” is by value: 23%, NPR 55.4 lakh of 2.40 crore billed (L-3). **Academics:** tiles for the four places, then attendance by grade with the Today rule: a percentage only for a grade where every class has marked, “Not taken” or “2 of 4 classes” otherwise (Q7, L-2). **People:** In today 49 of 52, Away 3 (49 + 3 = 52), and the 6 staff who can’t sign in first in Needs you. **Setup lives in its module (D1):** School year, Periods and bells, Grades and classes, Rooms under Academics; Fee structures and Discount rules under Finance; Users and access, Roles under People. Settings keeps only You and organization-wide rows (P-4). **Links, not places (Q3):** Curriculum, Agreements, Credit notes and Fees billed twice (the Repeats review) open from the overview as pushed pages with “‹ Academics” or “‹ Finance”; the module’s four places stay the dock’s four (screens 4 and 5).

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Academics](boards/academics.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |
| [2 · Finance](boards/finance.png) | title ✓ · row y 162 | title ✓ · row y 152 | title ✓ · row y 182 |
| [3 · People](boards/people.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |
| [4 · Curriculum, opened from Academics](boards/curriculum.png) | title ✓ · row y 288 | title ✓ · row y 578 | title ✓ · row y 585 |
| [5 · Agreements, opened from Finance](boards/agreements.png) | title ✓ · row y 303 | title ✓ · row y 476 | title ✓ · row y 513 |

## What each screen answers

- **1 · Academics.** Four tiles: Students, Classrooms and Exams open the module’s places, and Curriculum opens as a link. Attendance by grade uses the Today rule: “96% present” only for grades where every class has marked; “Not taken” in warning ink, or “2 of 3 classes”. The section header repeats the Today figure exactly: 212 of 598 marked · 14 of 40 classes. Setup rows for the year planner (P-8), periods, grades and rooms live here, not in Settings (D1). Desktop: the same page in the existing shell, with the Academics sidebar (← Today, Overview plus three places, Setup); tablet: tiles four across with the dock.
- **2 · Finance.** One Owed figure, NPR 1.85 crore, defined on the page as open invoices plus previous dues, split into Not due yet 1.52 crore (412 invoices) and Overdue 32.6 lakh (46 accounts). The parts add up to the whole; production showed 2.51, 2.66 and 2.7 crore on three screens (L-1). Paid so far is by value: 23%, 55.4 lakh of 2.40 crore (L-3; production said “3% paid”). Agreements, Credit notes and Fees billed twice are links (Q3); fee structures and discount rules are Finance setup (D1).
- **3 · People.** In today 49 of 52, Away 3, Can’t sign in 6, Leave requests 1: the four tiles add up and match Today. Needs you puts the six staff who can’t sign in first because they block attendance and marks. Users and access and Roles are People setup. No “Coming soon” card.
- **4 · Curriculum, opened from Academics.** Curriculum is no longer a place in the sidebar or dock. It opens from the Academics tile with “‹ Academics”, and Overview stays lit. **Tablet and desktop:** the existing list page (P-2): the band (48 courses by stage, 45 in the timetable, To check flags), search and Teacher pills, grade presets with Grade 7 pressed (“Showing 7 of 48”), and the table grouped by grade. **Phone:** the compact list with the Grade 7 chip.
- **5 · Agreements, opened from Finance.** Agreements (payment plans) open from “Also in Finance” with “‹ Finance”. Credit notes and Fees billed twice open the same way. Finance keeps four places: Overview, Payments, Invoices, Accounts. **Tablet and desktop:** the existing list page: the band (12 active, 10 on track and 2 behind; NPR 2,03,000 still to pay of 4,12,000 agreed; To do flags), the Status pill, the presets and the table. **Phone:** the compact list.

## Calls the docs don't cover (asked on #780)

- **Attendance by grade, partly marked.** A grade where some classes have marked shows “2 of 4 classes”, with no percentage, the same rule as the Today headline (Q7). Keep, or show the partial percentage in grey?
- **“Fees billed twice”** is the plain name used for the Repeats review page (each student and fee billed more than once in the year). Keep the name, or keep “Repeats”?
- **Finance overview for the principal.** The principal sees Finance with the same figures as the admin. Should a principal see Finance at all, or only Academics and People?
- **Users and access stays under People** (it moved out of Settings in #711, and the audit keeps it there). Confirm it is not part of “Settings = You + org-wide admin” (D1).

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p3 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-3-module-overviews && node docs/design/wave-5/prototypes/_build/readme.mjs p3
```

All names, schools, amounts and dates are invented sample data.
