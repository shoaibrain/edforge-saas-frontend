# P-4 · Navigation grammar and the tablet breakpoint (wave 5)

| | |
| --- | --- |
| **Status** | Round 3, for owner review. It follows two independent reviews ([`review-round-3.md`](../../review-round-3.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-4 · Navigation grammar and the tablet breakpoint (wave 5)](https://claude.ai/artifact/Dt6D7yTp77YTGSsLTvVDCH) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-4 · Navigation grammar One grammar on every width. • **Level 1** is the role’s places: Today, Academics, People and Finance for an admin; Today, Academics and People for a principal; Today, Classrooms and Students for a teacher; Today, Payments and Student accounts for an accountant (with “Also in Finance” links to Invoices, Agreements, Credit notes and Fee structures). • **Level 2** is a module’s Overview plus three places. Academics: Students, Classrooms, Exams. Finance: Payments, Invoices, Accounts. People: Staff, Leave, Attendance. • **Pushed** screens (a record, a classroom, Curriculum, Agreements) keep the module’s place lit and add back. **The shell per width (round 3, as the app does today):** • **Desktop, 1024 px and up** (and a landscape tablet, 1180): top bar with the school switcher menu, breadcrumb and avatar menu; 240 px sidebar. • **Tablet, 768 to 1023 px:** top bar with a compact switcher beside the breadcrumb; 68 px icon rail with the same places and badges. List pages are the desktop list pages with fewer columns; edits open as side panels; secondary header actions sit behind More. All targets are 44 px. • **Phone, under 768 px:** the glass dock: Level 1 with the account circle, Level 2 with a lead circle back to Today, pushed screens with back plus the main action. On wide screens the breadcrumb replaces the in-page back link, and a pushed screen’s main action moves to the header. **The sidebar follows the persona** (a change from today’s single sidebar): see the persona table in the README for what each role sees, which item is lit for each URL, and the badges. **Home is renamed Today.** **Settings = You + organization-wide admin (D1):** the account circle (phone) and the avatar (desktop, tablet) open the same groups: You (with Appearance and Language), This school, Organization. Module setup lives in each module.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Level 1: Today](boards/today-admin.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |
| [2 · Level 2: inside Academics](boards/academics.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |
| [3 · Level 2 place: Classrooms](boards/classes.png) | title ✓ · row y 253 | title ✓ · row y 757 | title ✓ · row y 558 |
| [4 · Pushed: Class 7 B](boards/classroom.png) | title ✓ · row y 273 | title ✓ · row y 251 | title ✓ · row y 253 |
| [5 · Account: sheet and avatar menu](boards/account-admin.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |
| [6 · Teacher: Classrooms](boards/classes-teacher.png) | title ✓ · row y 159 | title ✓ · row y 177 | title ✓ · row y 179 |
| [7 · Accountant: Student accounts](boards/accounts.png) | title ✓ · row y 194 | title ✓ · row y 736 | title ✓ · row y 513 |
| [8 · Tablet in landscape: the desktop shell](boards/landscape.png) | – | – | – |

## What each screen answers

- **1 · Level 1: Today.** Level 1. Phone: the dock’s four places and the account circle. Tablet: the icon rail with the same places and badges, and the compact switcher in the top bar. Desktop: the existing shell, with the school switcher, “Good morning, Rajan” and the BS date in the top bar, and the same four places in the sidebar with the same badges, plus Calendar and Settings. Click Academics to go down a level.
- **2 · Level 2: inside Academics.** Level 2. The phone dock swaps to the module’s four places with a lead circle back to Today; the tablet rail does the same, with Today as its first item. On desktop the sidebar becomes “← Today”, Academics, Overview, Students, Classrooms, Exams, then the Setup group (School year, Periods and bells, Grades and classes, Rooms and departments). That is the existing sidebar, minus Curriculum and Calendar (Q3). The breadcrumb reads Today › Academics.
- **3 · Level 2 place: Classrooms.** A Level 2 place in the P-2 list page. **Tablet and desktop:** the existing Classrooms page. The band: Attendance today 14 of 40 classrooms, 212 of 598 students; Marks this term; Seats flags. Then the Teacher, Status and Sort pills and the By classroom / List switch, grade presets with counts (they add up to 40), and the table grouped by grade with each classroom’s Today and Marks. **Phone:** “Not marked yet” first, then “Marked today”. Every row opens the classroom.
- **4 · Pushed: Class 7 B.** Pushed. Phone: “‹ Classrooms” and the dock becomes back + “Take attendance” + an “Enter marks” circle. Tablet and desktop: the sidebar keeps Classrooms lit, the breadcrumb reads Today › Academics › Classrooms › Class 7 B, and both actions sit in the header.
- **5 · Account: sheet and avatar menu.** The account circle opens a sheet on the phone. On tablet and desktop the avatar in the top bar opens the same rows as a menu: You (profile, preferences, sign-in), This school (profile, attendance policy, branding), Organization (workspace, organization, activity log). Module setup appears only as links to its module (D1). Desktop also keeps Settings in the sidebar.
- **6 · Teacher: Classrooms.** A teacher has three Level 1 places (Today, Classrooms, Students) and no Level 2. Classrooms shows their day in time order on the Upper bells (P-8) with what each period still needs, then the rest of the week, Monday to Friday (Friday is the short day). The desktop sidebar and tablet rail have the same three, plus Calendar and Settings.
- **7 · Accountant: Student accounts.** An accountant’s Level 1 places are Today, Payments and Student accounts, plus “Also in Finance” links. **Tablet and desktop:** the live Student accounts page. The band: Owed now NPR 1.85 crore by 341 of 598 children, by age (not due 1.52 crore · 1–30 days 12.0 lakh · 31–60 8.4 · 60+ 12.2), previous dues 4.1 lakh kept apart; Most late by grade; To do (12 over 60 days late, 2 billed twice, 5 never paid). Chips: Owes 341 · Late 46 · Previous dues 18 · On an agreement 12 · Nothing owed 257 · All 598 (341 + 257 = 598, the Students list’s 598, L-4). Columns: Child, Owed, How late, Previous dues, Paid this year, Last payment. **Phone:** each row says “Owes 26,200 · 18,200 late”.
- **8 · Tablet in landscape: the desktop shell.** Decided in round 3: a tablet held sideways is 1180 px wide, so it follows the width rule and gets the desktop shell, as the app does today (top bar and 240 px sidebar). Portrait tablets (768–1023) keep the top bar and the 68 px icon rail. Only phones (below 768) get the dock.
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Students marked of enrolled; classes marked of classes | `useAttendanceOverview` → `/academics/attendance/overview` (`todaySummary`, `sectionCompletion`); shell `useHomeData` `useClassesNotMarkedCount` applies the expected-today rule | Exists |
| Active enrolled (598) and per grade | `useAcademicsOverview` `useEnrolledThisYear` → `/academics/dashboard/overview` (`totalEnrolled`, `byGradeLevel`) | Exists |
| Badges = Needs you counts | The same reads as P-1 per persona | Exists / derivable |
| Classrooms list: today and marks | `useClassroomsData` (attendance items, `classroomMarks`) | Derivable (already computed) |
| Student accounts page | `buildAccountsView`, as P-3 | Derivable (already computed) |

## Calls the docs don't cover (asked on #780)

- **Persona sidebars.** Today every role sees the same sidebar with items hidden. The boards give each role its own places (README table). Confirm the change.
- **Place names.** Classrooms for every role (the teacher’s “Classes” is renamed), and Student accounts, with “Accounts” as the phone dock’s short label. Both are deliberate changes from round 1. Agreed?
- **Pushed screens on wide screens.** The sidebar or rail keeps the place lit (Classrooms for Class 7 B), the breadcrumb ends with the page, and the main actions sit in the header. Confirm.

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p4 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-4-navigation && node docs/design/wave-5/prototypes/_build/readme.mjs p4
```

All names, schools, amounts and dates are invented sample data.
