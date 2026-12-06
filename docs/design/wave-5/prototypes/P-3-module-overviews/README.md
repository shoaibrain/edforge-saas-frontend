# P-3 · Module overviews (wave 5)

| | |
| --- | --- |
| **Status** | Round 4, for owner review: rebaselined against production ([`review-round-4.md`](../../review-round-4.md), [`baseline/`](../../baseline/README.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-3 · Module overviews (wave 5)](https://claude.ai/artifact/Ws9zbh2xTxLtCmYvfP4fNb) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-3 · Module overviews Each module opens on one overview, the same page on every width. Round 4 redraws all three after the owner’s comments (“brick wall”) and puts production’s overview beside each one. **One grammar for every overview, the list band’s T shape (owner’s baseline):** no cards. One surface with a header row across the top, a picture strip under it (Academics: the ten classrooms today; Finance: the year’s billing as one strip; People: everyone on staff), then figure columns divided by hairlines, each with label, number, bar or caption, and its action. Panels below (timeline, month chart, today’s payments) use the same surface and header row; setup is a quiet row of links. On tablet and desktop the breadcrumb and sidebar name the page, so the big title is gone there; the phone keeps it. **Finance (L-1):** Billed this year NPR 2.61 crore as one strip: Collected 61.0 lakh (23%), Not due yet 1.69 crore, and Late 31.4 lakh aged 1–30 / 31–60 / 60+ days (11.8 / 8.1 / 11.5 lakh). **Owed NPR 2.00 crore** is the bracket over not due plus late, so the definition is on the screen. Previous dues (NPR 1.9 lakh on 8 accounts) sit outside the strip, named apart. The same figures appear on Today, Student accounts and the phone. **Academics (L-2, L-22, L-23):** “113 of 272 marked · 4 of 10 classrooms taken” and the ten classrooms as tiles; this replaces the Classrooms › Attendance tab, which merges here. “2 exams ready to publish · 51 report cards” names exams and cards apart. At risk = below 90% this term (Q7). **People:** 22 of 24 working today, and the staff room drawn as faces: away in orange, can’t sign in with a red dot. Users, access and roles are set up in Settings (D1), as phone People already says today. **Links, not places (S1):** Curriculum opens from the Academics header; Agreements, Credit notes and Fees billed twice open from Finance’s link row. None is a sidebar place. **Search hints:** an empty search box cycles through real examples of what it finds (“Try a receipt: R-2083-4411”), every 3 seconds; reduced motion shows the plain placeholder. This is in the shared kit, so every app’s search does it. **Who sees what:** the principal sees Academics and People; Finance is drawn for the organization admin.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Academics](boards/academics.png) | title ✓ · row y 102 | title ✓ · row y 120 | title ✓ · row y 122 |
| [1b · Academics at scale: 114 classrooms, long names](boards/academics-scale.png) | title ✓ · row y 102 | title ✓ · row y 120 | title ✓ · row y 122 |
| [2 · Finance (organization admin)](boards/finance.png) | title ✓ · row y 140 | title ✓ · row y 112 | title ✓ · row y 114 |
| [3 · People](boards/people.png) | title ✓ · row y 100 | title ✓ · row y 72 | title ✓ · row y 74 |
| [4 · Curriculum, opened from Academics](boards/curriculum.png) | title ✓ · row y 288 | title ✓ · row y 678 | title ✓ · row y 544 |
| [5 · Agreements, opened from Finance](boards/agreements.png) | title ✓ · row y 274 | title ✓ · row y 527 | title ✓ · row y 489 |

## Today in production, and what changed

Each screen sits beside the matching production board from [`baseline/`](../../baseline/README.md) (captured on the internal-dev test tenant as the organization admin; names masked). L-numbers are the live findings in the baseline README, §3.

| Screen | Today boards | Closes | What changed and why |
| --- | --- | --- | --- |
| 1 · Academics | [phone/02-academics.jpg](../../baseline/phone/02-academics.jpg), [desktop/02-academics.jpg](../../baseline/desktop/02-academics.jpg) | L-2, L-22, L-23, L-17 | Production: phone shows “Classes 9” and “8 results ready to publish”; desktop opens on “Good morning, Admin” with 20/14/11 cards per exam, and attendance lives on a separate Classrooms › Attendance tab (“92.1% · 38 of 71 marked”, desktop/24). Proposed: one classroom count, 10, and “113 of 272 marked · 4 of 10 classrooms taken” with the ten classrooms drawn as tiles, so the Attendance tab merges here (L-2, L-22). “2 exams ready to publish · 51 report cards” (L-23). At risk is below 90% (L-17). Curriculum moves from tile and sidebar to a header link (S1). |
| 2 · Finance (organization admin) | [phone/09-finance.jpg](../../baseline/phone/09-finance.jpg), [tablet/05-finance.jpg](../../baseline/tablet/05-finance.jpg), [desktop/08-finance.jpg](../../baseline/desktop/08-finance.jpg) | L-1 | Production: phone Finance implies 2.52 crore owed (Not due 2.2 crore + Overdue 31.3 lakh on 167 invoices), while desktop and phone Accounts say 2.66 crore, aged by account (60+ days 38.2 lakh). Proposed: one strip for the year’s billing, with Owed NPR 2.00 crore drawn as the bracket over not due (1.69 crore) and late (31.4 lakh, aged 1–30 / 31–60 / 60+). Previous dues sit outside it. The same total is used on every width and on Student accounts (L-1). The five Needs you rows become four figure columns in the same band, numbers first. |
| 3 · People | [phone/14-people.jpg](../../baseline/phone/14-people.jpg), [tablet/08-people.jpg](../../baseline/tablet/08-people.jpg), [desktop/13-people.jpg](../../baseline/desktop/13-people.jpg) | L-24 | Production: two tiles on the phone and three dense bands plus five Needs you rows on wide screens; the sidebar holds Users & access and Roles & permissions. Proposed: one band whose strip is the staff room as faces (away and can’t-sign-in marked on the face), with columns for Working today 22 of 24, Can’t sign in 3, Leave to decide 1 and Logins 21 of 24; then the week’s leave on a timeline and the teams as one bar. Users, access and roles move to Settings (D1); the phone’s “set up in Settings” row is the pattern everywhere. |
| 4 · Curriculum, opened from Academics | [desktop/20-curriculum.jpg](../../baseline/desktop/20-curriculum.jpg) | – | Production: Curriculum is a sidebar place with its own TO CHECK chip panel. Proposed: it opens from the Academics header with “‹ Academics” and Overview stays lit; the list keeps the production list grammar (band, pills, presets, table). The chip panel becomes the one “things to fix” pattern (P-2). |
| 5 · Agreements, opened from Finance | not captured | – | Not captured in the baseline. Production lists Agreements as a sidebar place under Billing. Proposed: it opens from Finance’s link row with “‹ Finance”, like Credit notes and Fees billed twice; Finance keeps four places (Overview, Invoices, Accounts, Payments). |

## What each screen answers

- **1 · Academics.** The band’s strip is the ten classrooms today (taken: “29 of 30” with a bar; not marked: outlined in gold); each opens Classrooms. Its columns: Attendance 113 of 272 marked, At risk 11, Exams 2, Students 272. Then the next four dates on a timeline, and Setup as a link row: School year (the planner, P-8), Periods and bells, Grades and classes, Rooms.
- **1b · Academics at scale: 114 classrooms, long names.** The strip switches form at 12 classrooms. Up to 12: one tile each with a short code (grade number and section), never the full name; a long code ends in an ellipsis. Above 12: a grade per row. On desktop the grades sit in two columns, so 19 grades take 10 rows; the full grade name truncates with an ellipsis and shows whole on hover. Phone and tablet rows use the grade’s short name (“11 Mgmt” for “Grade 11 Management, Hotel and Travel”), and the phone counts read “1/7”. Each classroom is a 16 px square (13 px on the phone): filled when taken, outlined in gold when not marked, a red foot when 3 or more are absent. “3 of 8 taken” ends the row. Grades are sorted least taken first, so what needs a nudge is on top and finished grades sink. This is a stress test for a large school with long section names, not the sample school. A square opens that classroom. The columns count the same squares: classrooms not marked, classrooms with 3 or more absent.
- **2 · Finance (organization admin).** Take a payment’s search comes first. The band’s strip is the year’s money: collected, not due, then late in three ages, with Owed bracketed over the last four so its definition is visible. Its columns: Late 64 accounts, Paid twice? 2, Never paid 3, Billed twice 2, each with its action. Then Collected by month (Mangsir NPR 11,00,400 from 186 payments) beside Today (NPR 1,10,700, 11 payments). Agreements, Credit notes and Fees billed twice are links, not places.
- **3 · People.** Same figures as Today and Staff: 22 of 24 working, Prem Ojha sick until 23 Mangsir, Durga Kunwar on casual leave, 3 can’t sign in (2 invited, 1 with no login), 1 leave request. Teams: Teaching 16, Leadership 1, Support 7.
- **4 · Curriculum, opened from Academics.** Curriculum is no longer a place in the sidebar, rail or dock. **Tablet and desktop:** the existing list page (P-2): the band (48 courses by stage, 45 in the timetable, To check flags), search and Teacher pills, grade presets with Grade 7 pressed (“Showing 7 of 48”), and the table. **Phone:** the compact list with the Grade 7 chip.
- **5 · Agreements, opened from Finance.** The two agreements that are behind are the two late accounts on an agreement in Student accounts. **Tablet and desktop:** the existing list page: the band (5 active, 3 on track and 2 behind; NPR 1,14,000 still to pay of 1,90,000 agreed), the Status pill, the presets and the table. **Phone:** the compact list.
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Students marked of enrolled; classes marked of classes | `useAttendanceOverview` → `/academics/attendance/overview` (`todaySummary`, `sectionCompletion`); shell `useHomeData` `useClassesNotMarkedCount` applies the expected-today rule | Exists |
| Active enrolled (272) and per grade | `useAcademicsOverview` `useEnrolledThisYear` → `/academics/dashboard/overview` (`totalEnrolled`, `byGradeLevel`) | Exists |
| Finance: owed, ages, previous dues, chips | `buildAccountsView` over student accounts, open invoices and agreements; `/student-accounts/summary` for the header | Derivable (server-side ageing is pending in the backend) |
| Finance: paid so far, month strip | `useDashboardSummary` (`collectionRate`); `buildOverview` over year invoices and payments | Exists / derivable |
| People: working today, away, logins, leave | `usePeopleRoster` and `rosterCounts`; People `needsYou` | Derivable (already computed) |
| Academics: exams to publish, marks | shell `useHomeData` exams-to-publish; `classroomMarks` | Exists / derivable |
| Agreements: instalment late | `useSchoolAgreements` | Exists |

## Calls the docs don't cover (asked on #780)

- **The band as the summary system.** The T-shaped band (header row, picture strip, figure columns) now opens every overview as well as every list. Round 4 also carries it to wide Today and to Schools (P-6). Anywhere else you want it?
- **“Fees billed twice”** is the plain name for the Repeats review page. Keep it, or keep “Repeats”?
- **Search hints** rotate every 3 seconds and only while the box is empty. Keep them on every search, or only on the big ones (Take a payment, Students, Payments)?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p3 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-3-module-overviews && node docs/design/wave-5/prototypes/_build/readme.mjs p3
```

All names, schools, amounts and dates are invented sample data.
