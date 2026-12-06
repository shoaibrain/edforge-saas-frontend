# P-1 · Home = Today, widened (wave 5)

| | |
| --- | --- |
| **Status** | Round 4, for owner review: rebaselined against production ([`review-round-4.md`](../../review-round-4.md), [`baseline/`](../../baseline/README.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-1 · Home = Today, widened (wave 5)](https://claude.ai/artifact/B9Qj8iBp7LNuqobyCtZDER) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-1 · Home = Today, widened Desktop and tablet Home become the phone’s Today (D3): the same large title, the same cards per role, the same Needs you rows and the same lower list. No KPI band, no widget grid. The shell stays as it is today: desktop has the top bar (school switcher, “Good morning” with the BS date, avatar) and the 240 px sidebar; tablet has the top bar with a compact switcher and the 68 px icon rail; only the phone has the dock. **Home is renamed Today** in the sidebar and rail (a deliberate change). **The attendance headline is honest (Q7, L-2):** while marking is incomplete it says “113 of 272 marked · 4 of 10 classrooms taken”, never a percentage; “94% present” appears only once every enrolled student is marked (screen 5). The same sentence is used on Today, the Academics overview and Classrooms. **Badges count only what Needs you lists** for that role: admin Academics 6, People 3, Finance 64; principal Academics 6, People 1; teacher Classrooms 1; accountant Accounts 64, Payments 2. When the last classroom is taken, the 6 goes from Needs you and the badge together (screen 5). **Layout (round 4, the owner’s T band):** on tablet and desktop the four cards become one band. A header row names the day, a picture strip shows the persona’s day (the 10 classrooms for admin and principal, the teacher’s periods, the accountant’s payments as blocks sized by amount), then the same four figures sit as columns divided by hairlines, each with its button as the go link. Needs you and Coming up sit below as panels. “Coming up” is not a figure column because its panel is right there. Phone: the swipeable cards with dots, unchanged from round 1 except the headline. Each card’s button opens the place that owns the figure; the figure is the same number there (L-1…L-4). The data source for every figure is in the README. **Round 4, rebaselined:** each screen now has production’s Home beside it (captured as the organization admin, at the same three widths). Production opens on a KPI band (Enrolled 269 · Active classrooms 10 · Today’s attendance 91.4%, taken in 3 of 10 · Owed now 2.7 crore), then an attendance trend chart with an 80% target line, and a fee card. Proposed drops the band and the widget grid (D3), so the 80% line leaves with the chart. Wherever attendance is judged (Students, classroom Progress, At risk), the line is 90% (Q7, L-17).

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Organization admin](boards/today-admin.png) | title ✓ · row y 100 | title ✓ · row y 72 | title ✓ · row y 74 |
| [2 · Principal](boards/today-principal.png) | title ✓ · row y 100 | title ✓ · row y 72 | title ✓ · row y 74 |
| [3 · Teacher](boards/today-teacher.png) | title ✓ · row y 100 | title ✓ · row y 72 | title ✓ · row y 74 |
| [4 · Accountant](boards/today-accountant.png) | title ✓ · row y 100 | title ✓ · row y 72 | title ✓ · row y 74 |
| [5 · Principal, after every student is marked](boards/today-done.png) | title ✓ · row y 100 | title ✓ · row y 72 | title ✓ · row y 74 |

## Today in production, and what changed

Each screen sits beside the matching production board from [`baseline/`](../../baseline/README.md) (captured on the internal-dev test tenant as the organization admin; names masked). L-numbers are the live findings in the baseline README, §3.

| Screen | Today boards | Closes | What changed and why |
| --- | --- | --- | --- |
| 1 · Organization admin | [phone/01-home.jpg](../../baseline/phone/01-home.jpg), [tablet/01-home.jpg](../../baseline/tablet/01-home.jpg), [desktop/01-home.jpg](../../baseline/desktop/01-home.jpg) | L-2, L-17, L-23, L-1 | Production says “91% · 35 of 269 students marked” on the phone and “91.4% · taken in 3 of 10 classrooms” on desktop. Proposed uses one sentence on every width, “113 of 272 marked · 4 of 10 classrooms taken”, with no percentage until every enrolled student is marked (L-2). The trend chart and its 80% target leave Home with the widget grid; at risk is below 90% wherever it is shown (L-17). “Ready to publish” counts exams, and names cards apart: “2 exams · 51 report cards” (L-23). Owed now leaves Home for Finance, where it has one definition (L-1). |
| 2 · Principal | [phone/01-home.jpg](../../baseline/phone/01-home.jpg), [tablet/01-home.jpg](../../baseline/tablet/01-home.jpg), [desktop/01-home.jpg](../../baseline/desktop/01-home.jpg) | L-2, L-23 | Production shows every role the admin’s Home; the boards were captured as the organization admin. The principal gets the same attendance sentence and exam wording as the admin, today’s takings without opening Finance, and badges that count only their own Needs you rows. |
| 3 · Teacher | [phone/01-home.jpg](../../baseline/phone/01-home.jpg), [tablet/01-home.jpg](../../baseline/tablet/01-home.jpg), [desktop/01-home.jpg](../../baseline/desktop/01-home.jpg) | – | Production shows every role the admin’s Home; the boards were captured as the organization admin. A teacher today lands on the school-wide KPI page. Proposed starts on their own day: the next classroom (Grade 7 A, roll call not taken), marks to enter, and their periods. |
| 4 · Accountant | [phone/01-home.jpg](../../baseline/phone/01-home.jpg), [tablet/01-home.jpg](../../baseline/tablet/01-home.jpg), [desktop/01-home.jpg](../../baseline/desktop/01-home.jpg) | L-1 | Production shows every role the admin’s Home; the boards were captured as the organization admin. Production shows “Owed now 2.7 crore · 31.3 lakh overdue” on Home and 2.52 crore on phone Finance. Proposed shows Late NPR 31.4 lakh with the same meaning and figure on Today, Finance and Student accounts, on every width (L-1). |
| 5 · Principal, after every student is marked | [phone/01-home.jpg](../../baseline/phone/01-home.jpg), [tablet/01-home.jpg](../../baseline/tablet/01-home.jpg), [desktop/01-home.jpg](../../baseline/desktop/01-home.jpg) | L-2 | Production shows a percentage from the first mark (91.4% with 3 of 10 classrooms taken). Proposed says “272 of 272 marked” and shows 94% present only when every enrolled student is marked; the Needs you row and the badge go together. |

## What each screen answers

- **1 · Organization admin.** Admin: Attendance, Fees today, Logins, Exams (Coming up as a card on the phone only). Needs you: 6 classrooms not marked, 3 staff can’t sign in, 64 accounts late, 2 exams to publish; the sidebar badges are exactly those (Academics 6, People 3, Finance 64).
- **2 · Principal.** Principal: Attendance, Fees today, Exams, Staff away (Coming up on the phone). The principal has no Finance place, so the fees card is read-only and opens nothing (data source: the Today summary). Needs you: 6 classrooms not marked, 2 exams, 1 leave request; badges Academics 6 and People 1.
- **3 · Teacher.** Teacher: Up next (Grade 7 A at 10:30, your classroom: roll call not taken), Marks to enter, Your day, Your students. The day follows the Upper bell set in P-8: 9:45, 10:30, 12:15, free 1:30 to 2:10, 2:10, 2:50. Three places only (Today, Classrooms, Students); badge Classrooms 1.
- **4 · Accountant.** Accountant: Take a payment, Collected today, Late, Due this week. Needs you: 64 accounts late; 2 payments may be paid twice; 3 children owe and have never paid (all three exist as flags on Payments and Student accounts). Badges Accounts 64, Payments 2. “Late NPR 31.4 lakh” is the Finance overview’s figure, to the rupee.
- **5 · Principal, after every student is marked.** At 2:00 every class has marked, so the headline becomes “272 of 272 marked · 94% present · 16 absent” and its button lists the absent. The “6 classrooms not marked” row leaves Needs you and the Academics badge goes with it. Before that moment no percentage is shown anywhere (L-2: production showed “100% present” with 17 of 269 marked).
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Students marked of enrolled; classes marked of classes | `useAttendanceOverview` → `/academics/attendance/overview` (`todaySummary`, `sectionCompletion`); shell `useHomeData` `useClassesNotMarkedCount` applies the expected-today rule | Exists |
| Active enrolled (272) and per grade | `useAcademicsOverview` `useEnrolledThisYear` → `/academics/dashboard/overview` (`totalEnrolled`, `byGradeLevel`) | Exists |
| Fees today, payment count, cash and bank | `counterDay()` over `useSchoolPaymentHistory` (whole list); `usePaymentsSummary` gives the total without the method split | Derivable |
| Late, 64 accounts; owe and never paid; billed twice | `buildAccountsView` (`accounts-view.ts`): `band`, `flags.never_paid`, `flags.repeats` | Derivable (already computed on Student accounts) |
| Payments that may be paid twice | `samePaymentTwice()` (`lib/finance/signals.ts`) | Derivable |
| Staff can't sign in; away; leave to decide | `/staff/summary` (`useStaffCantSignIn`); `usePeopleRoster` `rosterCounts.away`; People `needsYou` requests | Exists / derivable (Today would load the whole roster; a count read is a backend ask) |
| Results to publish | shell `useHomeData` `useExamsToPublishCount` → `/academics/exams?status=closed` | Exists |
| Teacher: Up next, Your day, roll call state | `teacherDay()` (`lib/teacher-day.ts`) from class periods, the teacher's sections and attendance items | Derivable (already on the phone) |
| Marks entered of total | `classroomMarks` over `useBulkSectionGrades` (one call per classroom) | Derivable |
| Coming up | School calendar dates and grading periods (the planner reads) | Derivable; one upcoming-events read is a backend ask |

## Calls the docs don't cover (asked on #780)

- **The T band on wide Today.** Tablet and desktop replace the coloured cards with the overview band (header row, picture strip, four figure columns), the grammar the owner picked on P-3. The phone keeps its swipeable cards. Right split?
- **Where the attendance “no %” rule applies.** The headline shows no percentage until every enrolled student is marked (Q7). The Academics overview’s attendance list follows the same rule per classroom (“Not marked”, or “29 of 30 present”). The boards assume that is right.
- **Organization admin with several schools.** Today shows the active school. Should an admin with more than one school see an organization Today instead (P-6 covers `/schools`)?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p1 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-1-home-today && node docs/design/wave-5/prototypes/_build/readme.mjs p1
```

All names, schools, amounts and dates are invented sample data.
