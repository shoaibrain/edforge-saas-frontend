# P-2 · List board: Students, Payments, Staff (wave 5)

| | |
| --- | --- |
| **Status** | Draft for owner review (round 2: existing desktop list pages kept). Nothing is built from it until the owner approves. |
| **Canvas** | [P-2 · List board: Students, Payments, Staff (wave 5)](https://claude.ai/artifact/GaPpiDD6bJWEYJKBDaZT6E) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-2 · List board: Students, Payments, Staff The list template for every list page (Students, Classrooms, Exams, Invoices, Student accounts, Payments, Staff, Leave, Users & access). **Round 2:** tablet and desktop keep the list pages EdForge already has; only the phone gets the compact list. **Tablet and desktop: the existing page, kept.** In order: 1. The header line: title, a short description and today’s date, with Export and the primary action. Line tabs where the page has them (Students · Families · Guardians · Enrollments). 2. The pulse band (page-kit `PulseBand`): progress first and flags second. Each flag is a colour-coded filter with a count, pressed while it filters. 3. The pill toolbar: the search pill, then filter pills (`PillSelect`: the name quiet, the value bold, gold while it narrows the list). Sort, the view switch and Export sit on the right. Each pill opens its own menu, so there is no single filter button. 4. Preset chips with counts (grades, methods, departments), the “Showing …” note and Show all, then the colour key (“Dates in BS”). 5. The table: uppercase column heads, group rows (by grade, by day), checkboxes, and a pager with rows per page. Tablet uses the same page with fewer columns and keeps the glass dock. Desktop uses the existing shell: top bar with the school switcher, breadcrumb and avatar; sidebar with “← Today”, the module’s Overview plus three places, and its setup group. **The figures follow L-1 to L-4:** 212 of 598 marked · 14 of 40 classes; Mangsir NPR 18,42,500 from 412 payments; 52 staff, 49 in, 3 away, 6 can’t sign in. They are the same on Today and the overviews. **Phone (approved in round 1):** one summary line (the band one tap away under Summary), search with a filter button and removable chips, card rows, and “Show 25 more”. **Same on every width:** rows are real links (L-5), server paging, and the same URL keys, so crossing 768 px keeps the filters (#752 LAY-11).

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Students](boards/students.png) | title ✓ · row y 286 | title ✓ · row y 666 | title ✓ · row y 616 |
| [2 · Phone: Summary opened](boards/students-summary.png) | title ✓ · row y 533 | – | – |
| [3 · Filters](boards/students-filter.png) | title ✓ · row y 286 | title ✓ · row y 666 | title ✓ · row y 616 |
| [4 · Filtered: below 80% attendance](boards/students-filtered.png) | title ✓ · row y 244 | title ✓ · row y 666 | title ✓ · row y 616 |
| [5 · No match](boards/students-empty.png) | title ✓ · row y 244 | title ✓ · row y 592 | title ✓ · row y 542 |
| [6 · A row opens the record](boards/student.png) | title ✓ · row y 222 | title ✓ · row y 212 | title ✓ · row y 242 |
| [7 · Payments](boards/payments.png) | title ✓ · row y 292 | title ✓ · row y 615 | title ✓ · row y 652 |
| [8 · Phone: Summary opened](boards/payments-summary.png) | title ✓ · row y 562 | – | – |
| [9 · Filters](boards/payments-filter.png) | title ✓ · row y 292 | title ✓ · row y 615 | title ✓ · row y 652 |
| [10 · Filtered: cash in Mangsir](boards/payments-filtered.png) | title ✓ · row y 308 | title ✓ · row y 615 | title ✓ · row y 652 |
| [11 · A row opens the receipt](boards/receipt.png) | title ✓ · row y 180 | title ✓ · row y 170 | title ✓ · row y 200 |
| [12 · Staff](boards/staff.png) | title ✓ · row y 204 | title ✓ · row y 524 | title ✓ · row y 488 |

## What each screen answers

- **1 · Students.** **Tablet and desktop:** the existing Students page. • Line tabs: Students 598 · Families · Guardians · Enrollments 3. • The band: Enrolled 598 by stage; Today 212 of 598 marked · 14 of 40 classes, with no percentage until every class has marked (Q7); To check flags. • The pill toolbar: search pill, Status pill, By grade / By family, Export. • Grade presets with counts, which add up to 598. The colour key. • The table grouped by grade: Student, Class, Guardian, Attendance bar, Fees owed, Today. Paged at 50. Tablet drops the Guardian column. **Phone:** the round-1 list, with one summary line and Summary.
- **2 · Phone: Summary opened.** Phone only. The band’s figures sit one tap away under “Summary”. Tablet and desktop show the band itself (screen 1).
- **3 · Filters.** **Tablet and desktop:** each filter pill opens its own menu, here Status (Active 598, Pending 3, Left or graduated 41, All 642). The flags and presets filter in one click. **Phone:** the filter sheet with Class, Status and Show. The groups match the desktop pills and flags.
- **4 · Filtered: below 80% attendance.** **Tablet and desktop:** the “9 Below 80%” flag is pressed. The table shows the 9, grouped by grade. The note reads “Showing 9 of 598 · Below 80%” with Show all. **Phone:** the same filter as a removable chip, with the count on the filter button. The summary line restates it: “9 of 598 active students · below 80% this term”.
- **5 · No match.** Never blank. It names the cause (the search and the pressed flag) and offers Clear search and Show all.
- **6 · A row opens the record.** Rows are links to the student’s page. Phone and tablet push it with “‹ Students”. On desktop it is a full page; the breadcrumb and the sidebar keep Students lit. Take a payment is the record’s action.
- **7 · Payments.** **Tablet and desktop:** the existing Payments page. • The band: the year chip and month strip; Collected in Mangsir, NPR 18,42,500 from 412 payments, split by method; the cash drawer, NPR 1,12,000 today; To check flags. • The toolbar: search pill, Month pill (gold: it narrows the list), Sort. • Method presets: All 412 · Cash 301 · Bank 98 · Cheque 13. • The table grouped by BS day. Today: 23 payments, NPR 1,84,500, the same as Today’s card. **Phone:** the summary line and the rows grouped by day.
- **8 · Phone: Summary opened.** Phone only. The method split, the day strip and the cash drawer, behind Summary.
- **9 · Filters.** **Tablet and desktop:** the Month pill’s menu (All year, or a month). **Phone:** the filter sheet with Method, Month and Class.
- **10 · Filtered: cash in Mangsir.** The Cash preset is pressed: “Showing cash in Mangsir 2083 · 301 payments”. Today’s cash rows add up to the drawer, NPR 1,12,000. Phone shows the same as a chip and a summary line.
- **11 · A row opens the receipt.** The receipt is a real URL. It is sent to guardians, so it never moves (Q1).
- **12 · Staff.** **Tablet and desktop:** the existing Staff page under People. • The band: On staff 52 by department; Today 49 in, 3 away; To do flags (6 can’t sign in, 1 leave to decide, 2 documents missing). • The pills: Department, Sign-in, Sort; the List / Cards switch. • Presets: All 52 · Teaching 44 · Support 7 · Leadership 1, and the “Can’t sign in 6” alert chip. • The table: Name, Department, Sign-in, Today, Joined (BS). **Phone:** the compact list. The figures match People and Today.

## Calls the docs don't cover (asked on #780)

- **D4 on desktop and tablet.** D4 replaced the bands with a summary line. Round 2 keeps the pulse band, flags and presets on desktop and tablet, as they ship today, and keeps D4’s server paging. Only the phone uses the summary line. Confirm that D4 now applies to the phone only.
- **Desktop page size.** The existing pager offers 25, 50 and 100 rows per page. The boards use 50 for Students and Payments and 25 for Staff and Student accounts. Should every list default to the same size?
- **Student status default.** The real page defaults to “Active and pending” (601). The boards default to “Active” so the list says 598, like Today and the overviews (L-4). Pending applications stay on the Enrollments tab. Agreed?
- **Phone summary line.** “598 active students · 14 absent today”. Is “absent today” the right second figure?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p2 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-2-list-board && node docs/design/wave-5/prototypes/_build/readme.mjs p2
```

All names, schools, amounts and dates are invented sample data.
