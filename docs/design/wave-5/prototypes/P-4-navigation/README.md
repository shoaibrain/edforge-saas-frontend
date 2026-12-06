# P-4 · Navigation grammar and the tablet breakpoint (wave 5)

| | |
| --- | --- |
| **Status** | Draft for owner review (round 2: existing desktop list pages kept). Nothing is built from it until the owner approves. |
| **Canvas** | [P-4 · Navigation grammar and the tablet breakpoint (wave 5)](https://claude.ai/artifact/Dt6D7yTp77YTGSsLTvVDCH) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-4 · Navigation grammar One grammar on every width. • **Level 1** is the role’s places: Today, Academics, People and Finance for an admin or principal; Today, Classes and Students for a teacher; Today, Payments and Accounts for an accountant. • **Level 2** is a module’s Overview plus three places. Academics: Students, Classrooms, Exams. Finance: Payments, Invoices, Accounts. People: Staff, Leave, Attendance. • **Pushed** screens (a record, a classroom, Curriculum, Agreements) keep the module’s place lit and add “‹ back”. **Desktop, 1024 px and up: the existing shell, kept (round 2).** • The top bar has the school switcher (it opens /schools for a multi-school admin, P-6), the breadcrumb (or “Good morning” and the BS date on Today) and the avatar menu. • The sidebar at Level 1 lists the role’s places, then Calendar and Settings as they are today. • Inside a module the sidebar shows “← Today”, the module name, Overview plus three places (Q3) and the module’s setup group (D1): Academics › Setup, Finance › Configuration, People › Access. • Edits open as side panels, and each list keeps its pill filters (P-2). **Phone, under 768 px, and tablet, 768 to 1023 px: the glass dock.** It shows Level 1 with the account circle, Level 2 with a lead circle back to Today, and pushed screens with back plus the screen’s main action. On a tablet, list pages use the desktop list page with fewer columns (band, pills, presets, table), not the phone’s card rows. Other pages are the phone layout widened. **Settings = You + organization-wide admin (D1):** the account circle (phone, tablet) and the avatar (desktop) open the same groups: You, This school, Organization. Desktop keeps its Settings page in the sidebar; it already has those groups. Module setup is not repeated in Settings: it lives in each module and only links from there.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Level 1: Today](boards/today-admin.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |
| [2 · Level 2: inside Academics](boards/academics.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |
| [3 · Level 2 place: Classrooms](boards/classes.png) | title ✓ · row y 253 | title ✓ · row y 614 | title ✓ · row y 582 |
| [4 · Pushed: Class 7 B](boards/classroom.png) | title ✓ · row y 273 | title ✓ · row y 267 | title ✓ · row y 297 |
| [5 · Account: sheet and avatar menu](boards/account-admin.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |
| [6 · Teacher: Classes](boards/classes-teacher.png) | title ✓ · row y 159 | title ✓ · row y 149 | title ✓ · row y 179 |
| [7 · Accountant: Student accounts](boards/accounts.png) | title ✓ · row y 223 | title ✓ · row y 519 | title ✓ · row y 519 |
| [8 · Tablet in landscape: which layout?](boards/landscape.png) | – | – | – |

## What each screen answers

- **1 · Level 1: Today.** Level 1. Phone and tablet: the dock’s four places and the account circle. Desktop: the existing shell, with the school switcher, “Good morning, Rajan” and the BS date in the top bar, and the same four places in the sidebar with the same badges, plus Calendar and Settings. Click Academics to go down a level.
- **2 · Level 2: inside Academics.** Level 2. The dock swaps to the module’s four places with a lead circle back to Today. On desktop the sidebar becomes “← Today”, Academics, Overview, Students, Classrooms, Exams, then the Setup group (School year, Periods and bells, Grades and classes, Rooms and departments). That is the existing sidebar, minus Curriculum and Calendar (Q3). The breadcrumb reads Today › Academics.
- **3 · Level 2 place: Classrooms.** A Level 2 place in the P-2 list page. **Tablet and desktop:** the existing Classrooms page. The band: Attendance today 14 of 40 classrooms, 212 of 598 students; Marks this term; Seats flags. Then the Teacher, Status and Sort pills and the By classroom / List switch, grade presets with counts (they add up to 40), and the table grouped by grade with each classroom’s Today and Marks. **Phone:** “Not marked yet” first, then “Marked today”. Every row opens the classroom.
- **4 · Pushed: Class 7 B.** Pushed. Phone and tablet: “‹ Classrooms” and the dock becomes back + “Take attendance” + an “Enter marks” circle. Desktop: the sidebar keeps Classrooms lit, the breadcrumb reads Today › Academics › Classrooms › Class 7 B, and both actions sit in the header.
- **5 · Account: sheet and avatar menu.** The account circle opens a sheet on phone and tablet. On desktop the avatar in the top bar opens the same rows as a menu: You (profile, preferences, sign-in), This school (profile, attendance policy, branding), Organization (workspace, organization, activity log). Module setup appears only as links to its module (D1). Desktop also keeps Settings in the sidebar.
- **6 · Teacher: Classes.** A teacher has three Level 1 places (Today, Classes, Students) and no Level 2. Classes shows their day in time order with what each period still needs, then the rest of the week. The desktop sidebar has the same three, plus Calendar and Settings.
- **7 · Accountant: Student accounts.** An accountant’s Level 1 places are Today, Payments and Accounts. **Tablet and desktop:** the existing Student accounts page. The band: Owed NPR 1.85 crore = not due 1.52 crore + overdue 32.6 lakh, by age; owed by grade (adds up to 1.85 crore); To do flags. Then the Grade and Sort pills, presets (All 598 · Owes 341 · Late 46 · Previous dues 18 · Paid up 257, where 341 + 257 = 598), and the table. Enrolled students only, the same 598 as the Students list (L-4). **Phone:** the compact list.
- **8 · Tablet in landscape: which layout?.** A tablet held sideways is 1180 px wide. Option A follows the width rule: the desktop shell with the top bar and sidebar. Option B keeps the dock. The Students page is the existing list page either way; only the navigation differs. Portrait tablets keep the dock in both options.

## Calls the docs don't cover (asked on #780)

- **Tablet list pages.** “New: tablet” said a tablet gets the widened phone layout. Round 2 keeps the dock on tablets but gives list pages the desktop list page with fewer columns (band, pill filters, presets, table), as the app already does at 768 px and up. Confirm.
- **Landscape tablets (1180 × 820).** By width they are desktop, so they would get the shell with the sidebar (option A). Or keep the dock at any tablet width (option B)? The list page is the same either way; only the navigation differs (screen 8).
- **Place names.** The boards keep the existing names: Classrooms for the admin place (URL /academics/classrooms) and Student accounts as the Finance page title. The phone dock shows “Accounts” for space. Use one name on every width?
- **Pushed screens on desktop.** The sidebar keeps the module’s place lit (Classrooms for Class 7 B), the breadcrumb ends with the page, and the dock’s main action (“Take attendance”) moves to the header. Confirm.

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p4 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-4-navigation && node docs/design/wave-5/prototypes/_build/readme.mjs p4
```

All names, schools, amounts and dates are invented sample data.
