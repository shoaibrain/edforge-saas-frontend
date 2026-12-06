# P-2 · List board: Students, Payments, Staff (wave 5)

| | |
| --- | --- |
| **Status** | Round 3, for owner review. It follows two independent reviews ([`review-round-3.md`](../../review-round-3.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-2 · List board: Students, Payments, Staff (wave 5)](https://claude.ai/artifact/GaPpiDD6bJWEYJKBDaZT6E) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-2 · List board: Students, Payments, Staff The list template for every list page. Tablet and desktop keep the list pages EdForge already has, aligned in round 3 to the live pages’ own columns, chips and bands; only the phone gets the compact list. **Tablet and desktop: the existing page, kept.** In order: 1. The header line: title, a short description and today’s date, with the primary action. Desktop shows Export and the like beside it; tablet puts them behind **More**. Line tabs where the page has them. 2. The pulse band (page-kit `PulseBand`): progress first, flags second. Each flag is a filter with a count, pressed while it filters; the All preset is then not lit. 3. The pill toolbar: the search pill, filter pills (`PillSelect`, gold while narrowing), then Sort and the view switch. 4. Preset chips with counts, the “Showing …” note and Show all, then the colour key (with “Dates in BS”). 5. The table: uppercase heads, group rows (dropped when fewer than 25 rows), checkboxes, a pager with rows per page. **25 rows per page everywhere.** 6. **A row opens Quick look in the page** (`?sel=`), exactly as the live pages do: at 1280 and up a card beside the table, which narrows to its key columns; below 1280 a card in the page flow (above the table on Students, after the list on Payments). It is never a panel over the page. A checkbox selects; the selection bar holds the bulk actions. **Phone (approved in round 1):** one summary line (the band one tap away under Summary), search with a filter button and removable chips, card rows with one trailing pill, and “Show 25 more”. A row pushes the record. The filter sheet offers the same filters as the pills and flags. **Paging:** the live pages load every page and filter on the device; wave 5 keeps that. Server paging is a backend dependency, not part of these boards. URL keys are the same on every width, so crossing 768 px keeps the filters (README). Figures follow L-1 to L-4: 212 of 598 marked · 14 of 40 classes; Mangsir NPR 18,42,500 from 412 payments; 52 on staff, 49 working, 6 can’t sign in.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Students](boards/students.png) | title ✓ · row y 314 | title ✓ · row y 831 | title ✓ · row y 592 |
| [2 · Phone: Summary opened](boards/students-summary.png) | title ✓ · row y 561 | – | – |
| [3 · Filters](boards/students-filter.png) | title ✓ · row y 314 | title ✓ · row y 831 | title ✓ · row y 592 |
| [4 · Filtered: below 80% attendance](boards/students-filtered.png) | title ✓ · row y 244 | title ✓ · row y 795 | title ✓ · row y 556 |
| [5 · No match](boards/students-empty.png) | title ✓ · row y 244 | title ✓ · row y 757 | title ✓ · row y 518 |
| [6 · A row opens Quick look](boards/student-look.png) | – | drawn scrolled to the list | drawn scrolled to the list |
| [7 · Rows selected](boards/students-selected.png) | – | title ✓ · row y 831 | title ✓ · row y 592 |
| [8 · The full record](boards/student.png) | title ✓ · row y 222 | title ✓ · row y 196 | title ✓ · row y 198 |
| [9 · Payments](boards/payments.png) | title ✓ · row y 292 | title ✓ · row y 694 | title ✓ · row y 624 |
| [10 · Phone: Summary opened](boards/payments-summary.png) | title ✓ · row y 562 | – | – |
| [11 · Filters](boards/payments-filter.png) | title ✓ · row y 292 | title ✓ · row y 694 | title ✓ · row y 624 |
| [12 · Filtered: cash in Mangsir](boards/payments-filtered.png) | title ✓ · row y 308 | title ✓ · row y 719 | title ✓ · row y 624 |
| [13 · A row opens Quick look](boards/payment-look.png) | – | drawn scrolled to the list | drawn scrolled to the list |
| [14 · The receipt](boards/receipt.png) | title ✓ · row y 214 | title ✓ · row y 188 | title ✓ · row y 156 |
| [15 · Staff](boards/staff.png) | title ✓ · row y 204 | title ✓ · row y 680 | title ✓ · row y 482 |

## What each screen answers

- **1 · Students.** **Tablet and desktop:** the existing Students page. • Line tabs: Students 598 · Families · Guardians · Enrollments 3. • The band: Enrolled 598 by stage; Today 212 of 598 marked · 14 of 40 classes, no percentage until every class has marked (Q7); To check flags. • The pill toolbar: search pill, Status pill, By grade / By family. • Grade presets with counts (they add up to 598), the colour key. • The live columns: Student, Classrooms, Guardian, Family, Attendance, Status. No fees column: it would need the finance permission on an Academics page. Paged at 25. Tablet drops Classrooms and Family. **Phone:** the round-1 list: one summary line, Summary, and today’s attendance as the row’s pill.
- **2 · Phone: Summary opened.** Phone only. The band’s figures sit one tap away under “Summary”. Tablet and desktop show the band itself (screen 1).
- **3 · Filters.** **Tablet and desktop:** each filter pill opens its own menu, here Status (Active 598, Pending 3, Left or graduated 41, All 642). The flags and presets filter in one click. **Phone:** the filter sheet with Class, To check and Show: the same filters as the desktop pills and flags.
- **4 · Filtered: below 80% attendance.** **Tablet and desktop:** the “9 Below 80%” flag is pressed. The table shows the 9, grouped by grade. The note reads “Showing 9 of 598 · Below 80%” with Show all. **Phone:** the same filter as a removable chip, with the count on the filter button. The summary line restates it: “9 of 598 active students · below 80% this term”.
- **5 · No match.** Never blank. It names the cause (the search and the pressed flag) and offers Clear search and Show all.
- **6 · A row opens Quick look.** As the live Students page does (`StudentsTab`, `StudentQuickLook`): a row click sets `?sel=` and the row stays highlighted with a tint bar; clicking it again closes it. • **Desktop, 1280 and up:** a 384 px card beside the table, in the page, sticky as the list scrolls. The table drops Classrooms, Family and Attendance while it is open, keeping Student, Guardian and Status. • **Below 1280 (tablet, 1024):** the same card in the page flow above the table, full width; the table is narrowed the same way. The card: name, number, age, grade, status and login; Family (guardian with call and message, siblings, Open family); This year (classroom, attendance, enrolled, reporting ID); Edit, More, Open profile. Esc or × closes it and hands focus back to the row. Both frames are drawn scrolled down to the list. The phone pushes the record (screen 8).
- **7 · Rows selected.** The checkbox selects without opening Quick look. Once one row is selected, a dark bar (page-kit `SelectionContextBar`) shows the count and the bulk actions: Add to a classroom, Message guardians, Export, Clear. The header checkbox selects the rows shown on this page only; the bar then offers “Select all 598”. The phone has no bulk selection in wave 5.
- **8 · The full record.** Phone: the row pushes the record with “‹ Students”, and the dock holds Edit. Tablet and desktop reach it from Quick look’s Open full page; the breadcrumb ends with the name and Students stays lit. Drawn for the principal, so there is no Fees section: Finance is not part of that role.
- **9 · Payments.** **Tablet and desktop:** the existing Payments page. • The band: the year chip and the month strip (bars to scale: Baishakh 9.2 … Mangsir 18.4 lakh, 55.4 lakh in all, the overview’s Paid so far); Collected in Mangsir, NPR 18,42,500 from 412 payments, by method; the cash drawer; To check flags. • The toolbar: search pill, Month pill (gold), Sort. • Method presets: All 412 · Cash 301 · Bank 98 · Cheque 13. • The table grouped by BS day, paged at 25. Today: 23 payments, NPR 1,84,500, the same as Today’s card. Receipt numbers belong to the payment and never change when you filter. **Phone:** the summary line and the rows grouped by day.
- **10 · Phone: Summary opened.** Phone only. The method split, the day strip and the cash drawer, behind Summary.
- **11 · Filters.** **Tablet and desktop:** the Month pill’s menu: All year, then Baishakh 2083 to Mangsir 2083. **Phone:** the filter sheet with Method, Month and Class.
- **12 · Filtered: cash in Mangsir.** The Cash preset is pressed: “Showing cash in Mangsir 2083 · 301 payments”. Today’s cash rows add up to the drawer, NPR 1,12,000. Phone shows the same as a chip and a summary line.
- **13 · A row opens Quick look.** As the live Payments page does (`PaymentQuickLook` in the page-kit `QuickLookPanel`): `?sel=`, the row highlighted. • **Desktop, 1280 and up:** a 400 px column beside the list, sticky; the table drops Applied to. • **Below 1280:** the card follows the list and pager in the page flow, so a tablet scrolls down to it (drawn scrolled). Students puts its card above the table instead: one rule for both is a question for the owner. The card: receipt number and status; the amount large, in words, the method and time, who paid for; Where the money went (each invoice, then Received); Receipt PDF, Send to guardian; Open the receipt, Refund, Void payment. The columns are the live ones: Receipt (with the time), Paid for, Applied to, Amount (with the method), Status.
- **14 · The receipt.** The receipt is a real URL sent to guardians, so it never moves (Q1) and carries everything a printed receipt needs: the date in BS and AD, the school’s name and PAN, the child, who paid, the method and who received it, what it paid against, and what is still owed (NPR 26,500, not yet due). Void or refund sits behind its own menu.
- **15 · Staff.** **Tablet and desktop:** the existing Staff page under People, as it ships. • The band: Working today 49 of 52 on staff (3 away, 0 suspended); Logins 46 of 52 can sign in (4 invited, 2 no login); To do flags (6 can’t sign in, 1 leave to decide, 3 missing a step). • The pills: Role, Login; Sort “Needs a look first”; List / Cards. • Show chips: On staff 52 · Working 49 · On leave 3 · Suspended 0 · New this year 4 · Left 2. • The live columns: Person, Today, Classrooms, Set up (four dots), Login. Tablet drops Classrooms and Set up. **Phone:** the compact list; “Can’t sign in” is about the login, “On leave” about today.
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Students marked of enrolled; classes marked of classes | `useAttendanceOverview` → `/academics/attendance/overview` (`todaySummary`, `sectionCompletion`); shell `useHomeData` `useClassesNotMarkedCount` applies the expected-today rule | Exists |
| Active enrolled (598) and per grade | `useAcademicsOverview` `useEnrolledThisYear` → `/academics/dashboard/overview` (`totalEnrolled`, `byGradeLevel`) | Exists |
| Students list, flags and attendance column | `useStudentsData` drains `useStudents` (200 a page) on the device; `useStudentRates` → `/academics/attendance/student-trends` | Exists (30-day rate, below 90% flag, as today) |
| Payments month list, strip, flags | `useSchoolPaymentHistory` drains all pages (no date filter yet); `buildOverview` per month; `samePaymentTwice()` | Exists / derivable; server paging is a backend ask |
| Receipt: invoices paid, still owed | The payment’s allocations and the child’s open invoices (`useSchoolOpenInvoices`) | Exists |
| Staff band, chips, Role and Login pills | `usePeopleRoster` (`/staff`, leave, `/users`, sections) and `rosterCounts` | Derivable (already computed) |

## Calls the docs don't cover (asked on #780)

- **D4 applies to the phone only.** Tablet and desktop keep the pulse band, flags and presets as they ship today. Confirm.
- **Student status default.** The live page defaults to “Active and pending” (601). The boards default to “Active” so the list says 598 like Today and the overviews (L-4); pending applications stay on the Enrollments tab. Agreed?
- **Phone summary line.** “598 active students · 14 absent so far · 212 of 598 marked”. Right figures?
- **Bulk actions on Students.** The selection bar offers Add to a classroom, Message guardians and Export. Which of these does wave 5 ship?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p2 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-2-list-board && node docs/design/wave-5/prototypes/_build/readme.mjs p2
```

All names, schools, amounts and dates are invented sample data.
