# P-4 · Navigation grammar and the tablet breakpoint (wave 5)

| | |
| --- | --- |
| **Status** | Round 4, for owner review: rebaselined against production ([`review-round-4.md`](../../review-round-4.md), [`baseline/`](../../baseline/README.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-4 · Navigation grammar and the tablet breakpoint (wave 5)](https://claude.ai/artifact/Dt6D7yTp77YTGSsLTvVDCH) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-4 · Navigation grammar One grammar on every width. • **Level 1** is the role’s places: Today, Academics, People and Finance for an admin; Today, Academics and People for a principal; Today, Classrooms and Students for a teacher; Today, Payments and Student accounts for an accountant (with “Also in Finance” links to Invoices and Fee structures). • **Level 2** is a module’s places after the S1 trim. Academics: Overview, Students, Classrooms, Exams, Calendar, plus Setup (School year, Periods and bells, Grades and classes, Rooms). Finance: Overview, Invoices, Student accounts, Payments, plus Setup (Fee structures, Discount rules). People: Overview, Staff, Leave. Curriculum, Agreements, Credit notes and Fees billed twice are links from their module, not places. Killed routes (Teachers, Analytics, Report card, People › Attendance) appear nowhere (screen 8 draws today’s sidebars beside these). • **Pushed** screens (a record, a classroom, Curriculum, Agreements) keep the module’s place lit and add back. **The shell per width (round 3, as the app does today):** • **Desktop, 1024 px and up** (and a landscape tablet, 1180): top bar with the school switcher menu, breadcrumb and avatar menu; 240 px sidebar. • **Tablet, 768 to 1023 px:** top bar with a compact switcher beside the breadcrumb; 68 px icon rail with the same places and badges. List pages are the desktop list pages with fewer columns; edits open as side panels; secondary header actions sit behind More. All targets are 44 px. • **Phone, under 768 px:** the glass dock: Level 1 with the account circle, Level 2 with a lead circle back to Today, pushed screens with back plus the main action. On wide screens the breadcrumb replaces the in-page back link, and a pushed screen’s main action moves to the header. **The sidebar follows the persona** (a change from today’s single sidebar): see the persona table in the README for what each role sees, which item is lit for each URL, and the badges. **Home is renamed Today.** **Settings = You + organization-wide admin (D1):** the account circle (phone) and the avatar (desktop, tablet) open the same groups: You, This school, Organization. **Round 4:** Users & access and Roles & permissions move from People to Settings › Organization (screen 7). School profile loses its dashboard: the Students, Staff and Classes tiles that showed “—” and the school-year strip go (L-24, screen 6). School year has one home, the planner under Academics › Setup; Settings only links to it. Module setup lives in each module.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Level 1: Today](boards/today-admin.png) | title ✓ · row y 100 | title ✓ · row y 72 | title ✓ · row y 74 |
| [2 · Level 2: inside Academics](boards/academics.png) | title ✓ · row y 102 | title ✓ · row y 120 | title ✓ · row y 122 |
| [3 · Level 2 place: Classrooms](boards/classes.png) | title ✓ · row y 253 | title ✓ · row y 617 | title ✓ · row y 464 |
| [4 · Pushed: Grade 7 A](boards/classroom.png) | title ✓ · row y 180 | title ✓ · row y 154 | title ✓ · row y 156 |
| [5 · Account: sheet and avatar menu](boards/account-admin.png) | title ✓ · row y 100 | title ✓ · row y 72 | title ✓ · row y 74 |
| [6 · Settings › School profile, without the dashboard](boards/settings-school.png) | title ✓ · row y 214 | title ✓ · row y 154 | title ✓ · row y 156 |
| [7 · Settings › Users & access (moved from People)](boards/settings-access.png) | title ✓ · row y 238 | title ✓ · row y 532 | title ✓ · row y 367 |
| [9 · Teacher: Classrooms](boards/classes-teacher.png) | title ✓ · row y 159 | title ✓ · row y 177 | title ✓ · row y 179 |
| [10 · Accountant: Student accounts](boards/accounts.png) | title ✓ · row y 194 | title ✓ · row y 736 | title ✓ · row y 513 |
| [8 · Sidebars: today and after the trim](boards/sidebars.png) | – | – | title ✓ · row y 156 |
| [11 · Tablet in landscape: the desktop shell](boards/landscape.png) | – | – | – |

## Today in production, and what changed

Each screen sits beside the matching production board from [`baseline/`](../../baseline/README.md) (captured on the internal-dev test tenant as the organization admin; names masked). L-numbers are the live findings in the baseline README, §3.

| Screen | Today boards | Closes | What changed and why |
| --- | --- | --- | --- |
| 1 · Level 1: Today | [phone/01-home.jpg](../../baseline/phone/01-home.jpg), [tablet/01-home.jpg](../../baseline/tablet/01-home.jpg), [desktop/01-home.jpg](../../baseline/desktop/01-home.jpg) | – | Production: Home is a place called Home, with Calendar and Settings below. Proposed: it is called Today on every width, the rail and sidebar keep the same places, and badges count only the Needs you rows. |
| 2 · Level 2: inside Academics | [phone/02-academics.jpg](../../baseline/phone/02-academics.jpg), [desktop/02-academics.jpg](../../baseline/desktop/02-academics.jpg) | – | Production’s Academics sidebar has 10 entries, including Curriculum and “School year & terms”, which also appears in Settings. Proposed: 5 places plus 4 in Setup. Curriculum opens from the header, and School year has one home, here. |
| 3 · Level 2 place: Classrooms | [phone/04-classrooms.jpg](../../baseline/phone/04-classrooms.jpg), [tablet/03-classrooms.jpg](../../baseline/tablet/03-classrooms.jpg), [desktop/04-classrooms.jpg](../../baseline/desktop/04-classrooms.jpg) | L-22, L-2 | Production: “Classes 9” on the phone, 10 on desktop, and “3 of 10 taken” beside “Marked today · 4 classes” (L-22). Proposed: 10 classrooms everywhere, and the headline is the Home sentence, “113 of 272 marked · 4 of 10 classrooms taken” (L-2). |
| 4 · Pushed: Grade 7 A | [phone/05-classroom-detail.jpg](../../baseline/phone/05-classroom-detail.jpg), [desktop/05-classroom-detail.jpg](../../baseline/desktop/05-classroom-detail.jpg) | L-16 | Production titles the same classroom by its section on the phone and by its course on desktop and the roll-call back link (L-16). Proposed: the title is the classroom’s name, Grade 7 A, on every surface and every back link; P-5 draws the full rule. |
| 5 · Account: sheet and avatar menu | [phone/16-settings.jpg](../../baseline/phone/16-settings.jpg) | – | Production’s phone Settings is already the D1 shape. Proposed adds Users & access and Roles & permissions under Organization (they leave People), and the “Set up in their module” rows point to Academics and Finance only. |
| 6 · Settings › School profile, without the dashboard | [desktop/15-settings-school.jpg](../../baseline/desktop/15-settings-school.jpg) | L-24 | Production’s School profile opens on a dashboard: Students, Staff and Classes tiles that show “—” while the page fetches all three (L-24), and a full school-year strip that duplicates the planner. Proposed: who the school is (name, type, place, codes), its settings as rows, and “Set up in Academics” links. School year opens the planner, its one home (P-8). |
| 7 · Settings › Users & access (moved from People) | [desktop/23-users-access.jpg](../../baseline/desktop/23-users-access.jpg) | – | Production: Users & access and Roles & permissions sit under ACCESS in the People sidebar (“67 people with an account”, “37 invitations expired”, test accounts in the rows). Proposed: they live in Settings › Organization, because an account spans every school in the organization. People keeps Overview, Staff and Leave. The page keeps production’s columns (Person, School roles, Account, Last sign-in) and its band, with the TO CHECK panel as the To fix column. |
| 9 · Teacher: Classrooms | not captured | – | Not captured: the baseline was taken as the organization admin. Production shows a teacher the same sidebar with items hidden; Proposed gives them three places. |
| 10 · Accountant: Student accounts | [phone/13-accounts.jpg](../../baseline/phone/13-accounts.jpg), [desktop/12-accounts.jpg](../../baseline/desktop/12-accounts.jpg) | L-1, L-15 | Production: phone Accounts says 2.66 crore owed while phone Finance implies 2.52 crore, and late is aged by account here but counted by invoice elsewhere (L-1). Proposed: the same Owed NPR 2.00 crore, split the same way, on Accounts, Finance and Today, on every width; the chips add up to the Students list’s 272 (L-15). |
| 8 · Sidebars: today and after the trim | [desktop/02-academics.jpg](../../baseline/desktop/02-academics.jpg) | – | Production’s module sidebars have 10 (Academics), 8 (Finance) and 5 (People) entries. After S1: 5 + 4 setup, 4 + 2 setup, and 3. Curriculum, Agreements, Credit notes and Fees billed twice become links from their module; Users & access and Roles & permissions move to Settings; “School year & terms” becomes the planner, with one home. |
| 11 · Tablet in landscape: the desktop shell | not captured | – | Not captured in landscape. Production already gives a 1180 px tablet the desktop shell; Proposed keeps that. |

## What each screen answers

- **1 · Level 1: Today.** Level 1. Phone: the dock’s four places and the account circle. Tablet: the icon rail with the same places and badges, and the compact switcher in the top bar. Desktop: the existing shell, with the school switcher, “Good morning, Rajan” and the BS date in the top bar, and the same four places in the sidebar with the same badges, plus Calendar and Settings. Click Academics to go down a level.
- **2 · Level 2: inside Academics.** Level 2. The phone dock swaps to the module’s four places with a lead circle back to Today; the tablet rail does the same, with Today as its first item. On desktop the sidebar becomes “← Today”, Academics, Overview, Students, Classrooms, Exams, Calendar, then the Setup group (School year, Periods and bells, Grades and classes, Rooms). That is the existing sidebar minus Curriculum, which opens from the Overview header (S1). The breadcrumb reads Today › Academics.
- **3 · Level 2 place: Classrooms.** A Level 2 place in the P-2 list page. **Tablet and desktop:** the existing Classrooms page. The band: Attendance today 4 of 10 classrooms taken, 113 of 272 marked; Marks this term 6 of 10; Seats flags. Then the Teacher, Status and Sort pills and the By classroom / List switch, presets (All 10, Not marked 6, Marked today 4), and the table with each classroom’s Today and Marks. **Phone:** “Not marked yet” first, then “Marked today”. Every row opens the classroom.
- **4 · Pushed: Grade 7 A.** Pushed. Phone: “‹ Classrooms” and the dock becomes back + “Take attendance” + an “Enter marks” circle. Tablet and desktop: the sidebar keeps Classrooms lit, the breadcrumb reads Today › Academics › Classrooms › Grade 7 A, and both actions sit in the header.
- **5 · Account: sheet and avatar menu.** The account circle opens a sheet on the phone. On tablet and desktop the avatar in the top bar opens the same rows as a menu: You (profile, preferences, sign-in & security), This school (profile, attendance policy, branding), Organization (workspace, organization, Users & access, Roles & permissions, activity log). Module setup appears only as links to its module (D1): School year, periods, grades and rooms to Academics; fee structures and discount rules to Finance. Desktop also keeps Settings in the sidebar.
- **6 · Settings › School profile, without the dashboard.** The page is settings, not a dashboard. The identity strip uses the overview band’s surface (name and status in the header row). The rows: Name, codes, place and contact (Complete); Attendance rules (Once a day); Branding; Change history. Then three links to Academics: School year (2083 · Term 3 of 4, opens the year planner), Grades and classes (10 grades · 10 classrooms), Rooms (16). The Settings sidebar replaces the module sidebar on desktop; tablet gets the same items on the rail; the phone pushes the page with “‹ Settings”.
- **7 · Settings › Users & access (moved from People).** The band: People 30 with an account (27 active, 2 invited, 1 no account); Signed in in the last 30 days 25 of 30; To fix (3 can’t sign in, 1 invite expired). Pills: Account, Role, School; List / Cards. The rows are the staff list’s people with their school role; those who can’t sign in come first. No email addresses are drawn. Tablet drops School roles; the phone shows the compact list.
- **9 · Teacher: Classrooms.** A teacher has three Level 1 places (Today, Classrooms, Students) and no Level 2. Classrooms shows their day in time order on the Upper bells (P-8) with what each period still needs, then the rest of the week, Monday to Friday (Friday is the short day). The desktop sidebar and tablet rail have the same three, plus Calendar and Settings.
- **10 · Accountant: Student accounts.** An accountant’s Level 1 places are Today, Payments and Student accounts, plus “Also in Finance” links. **Tablet and desktop:** the live Student accounts page. The band: Owed NPR 2.00 crore by 241 of 272 children, split as on the Finance overview (not due 1.69 crore · late 31.4 lakh: 1–30 days 11.8 · 31–60 8.1 · 60+ 11.5), previous dues 1.9 lakh kept apart (L-1); Most late by grade; To fix (18 over 60 days late, 2 billed twice, 3 never paid). Chips: Owes 241 · Late 64 · Previous dues 8 · On an agreement 5 · Nothing owed 31 · All 272 (241 + 31 = 272, the Students list’s 272, L-15). Columns: Child, Owed, How late, Previous dues, Paid this year, Last payment. **Phone:** each row says what is owed and how much of it is late.
- **8 · Sidebars: today and after the trim.** Today’s three sidebars on the top row, struck through where an entry leaves (red: reached as a link instead) or marked gold where it stays but is renamed or re-pointed. The trimmed sidebars sit underneath. Nothing killed (Teachers, Analytics, Report card, People › Attendance, the design-system page) appears in any nav, link, tile or empty state; their old URLs redirect for good (Q1).
- **11 · Tablet in landscape: the desktop shell.** Decided in round 3: a tablet held sideways is 1180 px wide, so it follows the width rule and gets the desktop shell, as the app does today (top bar and 240 px sidebar). Portrait tablets (768–1023) keep the top bar and the 68 px icon rail. Only phones (below 768) get the dock.
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Students marked of enrolled; classes marked of classes | `useAttendanceOverview` → `/academics/attendance/overview` (`todaySummary`, `sectionCompletion`); shell `useHomeData` `useClassesNotMarkedCount` applies the expected-today rule | Exists |
| Active enrolled (272) and per grade | `useAcademicsOverview` `useEnrolledThisYear` → `/academics/dashboard/overview` (`totalEnrolled`, `byGradeLevel`) | Exists |
| Badges = Needs you counts | The same reads as P-1 per persona | Exists / derivable |
| Classrooms list: today and marks | `useClassroomsData` (attendance items, `classroomMarks`) | Derivable (already computed) |
| Student accounts page | `buildAccountsView`, as P-3 | Derivable (already computed) |

## Calls the docs don't cover (asked on #780)

- **Persona sidebars.** Today every role sees the same sidebar with items hidden. The boards give each role its own places (README table). Confirm the change.
- **Users & access in Settings.** It moves from People to Settings › Organization, with Roles & permissions, because an account spans every school. People keeps Overview, Staff and Leave. Confirm.
- **Place names.** Classrooms for every role (the teacher’s “Classes” is renamed), and Student accounts, with “Accounts” as the phone dock’s short label. Both are deliberate changes from round 1. Agreed?
- **Pushed screens on wide screens.** The sidebar or rail keeps the place lit (Classrooms for Grade 7 A), the breadcrumb ends with the page, and the main actions sit in the header. Confirm.

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p4 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-4-navigation && node docs/design/wave-5/prototypes/_build/readme.mjs p4
```

All names, schools, amounts and dates are invented sample data.
