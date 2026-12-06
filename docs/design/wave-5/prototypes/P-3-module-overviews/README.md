# P-3 · Module overviews (wave 5)

| | |
| --- | --- |
| **Status** | Round 3, for owner review. It follows two independent reviews ([`review-round-3.md`](../../review-round-3.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-3 · Module overviews (wave 5)](https://claude.ai/artifact/Ws9zbh2xTxLtCmYvfP4fNb) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-3 · Module overviews Each module opens on one overview, the same page on every width: large title, the module’s figures, what needs you, then the module’s own setup. Every figure appears once, with the same number Today and the lists show (L-1…L-4). **Finance (admin):** one “Owed” figure, NPR 1.85 crore: **this year’s open invoices**, split into Not due yet 1.52 crore and Late 32.6 lakh (46 accounts, 12 over 60 days), which add up to it. Previous dues (NPR 4.1 lakh on 18 accounts, from before EdForge) are shown apart, as the live Student accounts page does. “Late” means past its due date by any number of days; there is no “over 30 days” figure anywhere. “Paid so far this year” is by value: 23%, NPR 55.4 lakh of 2.40 crore billed (L-3). **Academics:** tiles for the four places, then attendance by grade with the Today rule: a percentage only for a grade where every class has marked, “Not marked” or “2 of 4 classes” otherwise (Q7, L-2). School year shows “4 of 4 ready”, the same checklist as the planner (P-8). **People:** Working today 49 of 52, Away 3 (the same three people as Today and Staff), Can’t sign in 6, and those six first in Needs you. **Setup lives in its module (D1):** School year, Periods and bells, Grades and classes, Rooms under Academics; Fee structures and Discount rules under Finance; Users & access and Roles under People. **Links, not places (Q3):** Curriculum, Agreements, Credit notes and Fees billed twice open from the overview as pushed pages; the module keeps its Overview plus three places. **Who sees what:** the principal sees Academics and People; Finance is drawn for the organization admin (round 3: the principal has no Finance place).

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Academics](boards/academics.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |
| [2 · Finance (organization admin)](boards/finance.png) | title ✓ · row y 162 | title ✓ · row y 180 | title ✓ · row y 182 |
| [3 · People](boards/people.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |
| [4 · Curriculum, opened from Academics](boards/curriculum.png) | title ✓ · row y 288 | title ✓ · row y 730 | title ✓ · row y 561 |
| [5 · Agreements, opened from Finance](boards/agreements.png) | title ✓ · row y 303 | title ✓ · row y 527 | title ✓ · row y 489 |

## What each screen answers

- **1 · Academics.** Four tiles: Students, Classrooms and Exams open the module’s places, and Curriculum opens as a link. Attendance by grade uses the Today rule: “96% present” only for grades where every class has marked; “Not marked” in warning ink, or “2 of 3 classes”. The section header repeats the Today figure exactly: 212 of 598 marked · 14 of 40 classes. Setup rows for the year planner (P-8), periods, grades and rooms live here, not in Settings (D1). Desktop: the same page in the existing shell with the Academics sidebar (← Today, Overview plus three places, Setup); tablet: the same with the icon rail.
- **2 · Finance (organization admin).** One Owed figure, NPR 1.85 crore, defined on the page as this year’s open invoices, split into Not due yet 1.52 crore and Late 32.6 lakh (46 accounts, 12 over 60 days). Previous dues, NPR 4.1 lakh on 18 accounts, are named apart. The parts add up; production showed 2.51, 2.66 and 2.7 crore on three screens (L-1). Paid so far: 23% by value (L-3). Needs you lists only things with a source: 46 accounts late, 2 payments that may be paid twice, 5 children who owe and have never paid, 2 children billed twice.
- **3 · People.** Working today 49 of 52, Away 3, Can’t sign in 6, Leave requests 1, matching Today and the Staff list. Away today names the same three people as everywhere else: Prem Ojha and Gopal Bista (sick), Durga Kunwar (casual). Needs you puts the six who can’t sign in first (4 invited and not joined, 2 with no login). Users & access and Roles are People setup.
- **4 · Curriculum, opened from Academics.** Curriculum is no longer a place in the sidebar, rail or dock. It opens from the Academics tile with “‹ Academics”, and Overview stays lit. **Tablet and desktop:** the existing list page (P-2): the band (48 courses by stage, 45 in the timetable, To check flags), search and Teacher pills, grade presets with Grade 7 pressed (“Showing 7 of 48”), and the table grouped by grade. **Phone:** the compact list with the Grade 7 chip.
- **5 · Agreements, opened from Finance.** Agreements (payment plans) open from “Also in Finance” with “‹ Finance”; the two that are behind are the two late accounts on an agreement in Student accounts. Credit notes and Fees billed twice open the same way. Finance keeps four places: Overview, Payments, Invoices, Accounts. **Tablet and desktop:** the existing list page: the band (12 active, 10 on track and 2 behind; NPR 2,03,000 still to pay of 4,12,000 agreed; To do flags), the Status pill, the presets and the table. **Phone:** the compact list.
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Students marked of enrolled; classes marked of classes | `useAttendanceOverview` → `/academics/attendance/overview` (`todaySummary`, `sectionCompletion`); shell `useHomeData` `useClassesNotMarkedCount` applies the expected-today rule | Exists |
| Active enrolled (598) and per grade | `useAcademicsOverview` `useEnrolledThisYear` → `/academics/dashboard/overview` (`totalEnrolled`, `byGradeLevel`) | Exists |
| Finance: owed, ages, previous dues, chips | `buildAccountsView` over student accounts, open invoices and agreements; `/student-accounts/summary` for the header | Derivable (server-side ageing is pending in the backend) |
| Finance: paid so far, month strip | `useDashboardSummary` (`collectionRate`); `buildOverview` over year invoices and payments | Exists / derivable |
| People: working today, away, logins, leave | `usePeopleRoster` and `rosterCounts`; People `needsYou` | Derivable (already computed) |
| Academics: exams to publish, marks | shell `useHomeData` exams-to-publish; `classroomMarks` | Exists / derivable |
| Agreements: instalment late | `useSchoolAgreements` | Exists |

## Calls the docs don't cover (asked on #780)

- **Attendance by grade, partly marked.** A grade where some classes have marked shows “2 of 4 classes”, with no percentage, the same rule as the Today headline (Q7). Keep, or show the partial percentage in grey?
- **“Fees billed twice”** is the plain name for the Repeats review page. Keep it, or keep “Repeats”?
- **Users & access stays under People** (it moved out of Settings in #711). Confirm it is not part of “Settings = You + org-wide admin” (D1).

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p3 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-3-module-overviews && node docs/design/wave-5/prototypes/_build/readme.mjs p3
```

All names, schools, amounts and dates are invented sample data.
