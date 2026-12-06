# P-1 · Home = Today, widened (wave 5)

| | |
| --- | --- |
| **Status** | Round 3, for owner review. It follows two independent reviews ([`review-round-3.md`](../../review-round-3.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-1 · Home = Today, widened (wave 5)](https://claude.ai/artifact/B9Qj8iBp7LNuqobyCtZDER) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-1 · Home = Today, widened Desktop and tablet Home become the phone’s Today (D3): the same large title, the same cards per role, the same Needs you rows and the same lower list. No KPI band, no widget grid. The shell stays as it is today: desktop has the top bar (school switcher, “Good morning” with the BS date, avatar) and the 240 px sidebar; tablet has the top bar with a compact switcher and the 68 px icon rail; only the phone has the dock. **Home is renamed Today** in the sidebar and rail (a deliberate change). **The attendance headline is honest (Q7, L-2):** while marking is incomplete it says “212 of 598 marked · 14 of 40 classes”, never a percentage; “94% present” appears only once every class has marked (screen 5). **Badges count only what Needs you lists** for that role: admin Academics 26, People 6, Finance 46; principal Academics 26, People 1; teacher Classes 1; accountant Accounts 46, Payments 2. When the last class marks, the 26 goes from Needs you and the badge together (screen 5). **Layout:** desktop shows four cards side by side, tablet a 2 × 2 grid; “Coming up” is left out on both because its list sits beside Needs you. Phone: the swipeable cards with dots, unchanged from round 1 except the headline. Each card’s button opens the place that owns the figure; the figure is the same number there (L-1…L-4). The data source for every figure is in the README.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Organization admin](boards/today-admin.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |
| [2 · Principal](boards/today-principal.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |
| [3 · Teacher](boards/today-teacher.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |
| [4 · Accountant](boards/today-accountant.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |
| [5 · Principal, after every class has marked](boards/today-done.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |

## What each screen answers

- **1 · Organization admin.** Admin: Attendance, Fees today, Logins, Exams (Coming up as a card on the phone only). Needs you: 26 classes not marked, 6 staff can’t sign in, 46 accounts late, 2 results to publish; the sidebar badges are exactly those (Academics 26, People 6, Finance 46).
- **2 · Principal.** Principal: Attendance, Fees today, Exams, Staff away (Coming up on the phone). The principal has no Finance place, so the fees card is read-only and opens nothing (data source: the Today summary). Needs you: 26 classes not marked, 2 results, 1 leave request; badges Academics 26 and People 1.
- **3 · Teacher.** Teacher: Up next (Class 7 B at 10:30, your class: roll call not taken), Marks to enter, Your day, Your students. The day follows the Upper bell set in P-8: 9:45, 10:30, 12:15, free 1:30 to 2:10, 2:10, 2:50. Three places only (Today, Classes, Students); badge Classes 1.
- **4 · Accountant.** Accountant: Take a payment, Collected today, Late, Due this week. Needs you: 46 accounts late; 2 payments may be paid twice; 5 children owe and have never paid (all three exist as flags on Payments and Student accounts). Badges Accounts 46, Payments 2. “Late NPR 32.6 lakh” is the Finance overview’s figure, to the rupee.
- **5 · Principal, after every class has marked.** At 2:00 every class has marked, so the headline becomes “94% present · 562 of 598 students · all 40 classes marked” and its button lists the absent. The “26 classes” row leaves Needs you and the Academics badge goes with it. Before that moment no percentage is shown anywhere (L-2: production showed “100% present” with 17 of 269 marked).
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Students marked of enrolled; classes marked of classes | `useAttendanceOverview` → `/academics/attendance/overview` (`todaySummary`, `sectionCompletion`); shell `useHomeData` `useClassesNotMarkedCount` applies the expected-today rule | Exists |
| Active enrolled (598) and per grade | `useAcademicsOverview` `useEnrolledThisYear` → `/academics/dashboard/overview` (`totalEnrolled`, `byGradeLevel`) | Exists |
| Fees today, payment count, cash and bank | `counterDay()` over `useSchoolPaymentHistory` (whole list); `usePaymentsSummary` gives the total without the method split | Derivable |
| Late, 46 accounts; owe and never paid; billed twice | `buildAccountsView` (`accounts-view.ts`): `band`, `flags.never_paid`, `flags.repeats` | Derivable (already computed on Student accounts) |
| Payments that may be paid twice | `samePaymentTwice()` (`lib/finance/signals.ts`) | Derivable |
| Staff can't sign in; away; leave to decide | `/staff/summary` (`useStaffCantSignIn`); `usePeopleRoster` `rosterCounts.away`; People `needsYou` requests | Exists / derivable (Today would load the whole roster; a count read is a backend ask) |
| Results to publish | shell `useHomeData` `useExamsToPublishCount` → `/academics/exams?status=closed` | Exists |
| Teacher: Up next, Your day, roll call state | `teacherDay()` (`lib/teacher-day.ts`) from class periods, the teacher's sections and attendance items | Derivable (already on the phone) |
| Marks entered of total | `classroomMarks` over `useBulkSectionGrades` (one call per classroom) | Derivable |
| Coming up | School calendar dates and grading periods (the planner reads) | Derivable; one upcoming-events read is a backend ask |

## Calls the docs don't cover (asked on #780)

- **Four cards on wide screens.** Desktop (four across) and tablet (2 × 2) drop the “Coming up” card because its list sits beside Needs you. Keep, or show all five?
- **Where the attendance “no %” rule applies.** The headline shows no percentage until every expected class has marked (Q7). Should the Academics overview’s “attendance by grade” follow the same rule per grade (“Not marked” until the grade is complete)? The boards assume yes.
- **Organization admin with several schools.** Today shows the active school. Should an admin with more than one school see an organization Today instead (P-6 covers `/schools`)?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p1 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-1-home-today && node docs/design/wave-5/prototypes/_build/readme.mjs p1
```

All names, schools, amounts and dates are invented sample data.
