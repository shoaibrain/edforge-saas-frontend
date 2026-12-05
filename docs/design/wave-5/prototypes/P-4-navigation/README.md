# P-4 · Navigation grammar and the tablet breakpoint (wave 5)

| | |
| --- | --- |
| **Status** | Draft for owner review (round 1). Nothing is built from it until the owner approves. |
| **Canvas** | [P-4 · Navigation grammar and the tablet breakpoint (wave 5)](https://claude.ai/artifact/Dt6D7yTp77YTGSsLTvVDCH) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-4 · Navigation grammar One grammar on every width. **Level 1** is the role’s places: Today, Academics, People, Finance for an admin or principal; Today, Classes, Students for a teacher; Today, Payments, Accounts for an accountant. **Level 2** is a module’s four places: Overview plus three (Academics: Students, Classes, Exams; Finance: Payments, Invoices, Accounts; People: Staff, Leave, Attendance). **Pushed** screens (a record, a class, Curriculum or Agreements) keep the module’s place and add “‹ back”. **Breakpoints (“New: tablet”):** phone under 768 px and tablet 768 to 1023 px use the glass dock: Level 1 with the account circle, Level 2 with a lead circle back to Today, pushed with back plus the screen’s main action. Tablet is the phone widened: more columns, card rows, sheets; no tables and no sidebar. Desktop from 1024 px puts the same places in a sidebar: Level 1 items, and inside a module its four places as a second group; the account button sits at the bottom. Edits open as side panels, filters as popovers, the main action moves into the header. **Settings = You + organization-wide admin (D1):** the account circle (phone, tablet) or account button (desktop) opens the same three groups: You, This school, Organization. Module setup is not repeated there; it links to Academics, Finance and People. Curriculum, Agreements, Credit notes and Fees billed twice are links from their overview (P-3), not places (Q3).

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Level 1: Today](boards/today-admin.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 74 |
| [2 · Level 2: inside Academics](boards/academics.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 74 |
| [3 · Level 2 place: Classes](boards/classes.png) | title ✓ · row y 253 | title ✓ · row y 243 | title ✓ · row y 271 |
| [4 · Pushed: Class 7 B](boards/classroom.png) | title ✓ · row y 273 | title ✓ · row y 267 | title ✓ · row y 251 |
| [5 · Account: sheet and popover](boards/account-admin.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 74 |
| [6 · Teacher: Classes](boards/classes-teacher.png) | title ✓ · row y 159 | title ✓ · row y 149 | title ✓ · row y 133 |
| [7 · Accountant: Accounts](boards/accounts.png) | title ✓ · row y 223 | title ✓ · row y 184 | title ✓ · row y 222 |
| [8 · Tablet in landscape: which layout?](boards/landscape.png) | – | – | – |

## What each screen answers

- **1 · Level 1: Today.** Level 1: the dock’s four places and the account circle (phone, tablet); the same four as sidebar items with the same badges (desktop). Click Academics to go down a level.
- **2 · Level 2: inside Academics.** Level 2: the dock swaps to the module’s four places with a lead circle back to Today. On desktop the sidebar keeps Level 1 and adds the module’s four places as a second group. Curriculum is a tile, not a place (Q3).
- **3 · Level 2 place: Classes.** A Level 2 place: “Not marked yet” first, then “Marked today”, with the same 26 and 14 as Today and the Academics overview. Desktop shows a table; tablet and phone show card rows. Every row is a link.
- **4 · Pushed: Class 7 B.** Pushed: “‹ Classes” and the class’s secondary line. The dock becomes back + “Take attendance” + an “Enter marks” circle. On desktop the sidebar keeps Classes lit and both actions sit in the header.
- **5 · Account: sheet and popover.** The account circle opens a sheet on phone and tablet; the account button opens a popover beside the sidebar on desktop. The same rows on both: You (profile, preferences, sign-in), This school (profile, attendance policy, branding), Organization (workspace, organization, activity log). Module setup appears only as links to its module (D1: one home per setting).
- **6 · Teacher: Classes.** A teacher has three Level 1 places (Today, Classes, Students) and no Level 2. Classes shows their day in time order with what each period still needs, then the rest of the week. The desktop sidebar has the same three items.
- **7 · Accountant: Accounts.** An accountant has Today, Payments and Accounts as Level 1 places. Accounts defaults to the accounts of enrolled students (598, the same as the Students list; production listed 559 accounts against 269 students: L-4), with a filter for the rest. Overdue 46 accounts, NPR 32.6 lakh: the Finance overview’s figure.
- **8 · Tablet in landscape: which layout?.** A tablet held sideways is 1180 px wide. Option A follows the width rule (≥ 1024 = desktop: sidebar, table). Option B follows “a tablet gets the widened phone layout”: dock, card rows, the same as portrait. Asked on #780; the boards assume portrait tablets use option B either way.

## Calls the docs don't cover (asked on #780)

- **Landscape tablets (1180 × 820).** By width they are desktop (≥ 1024), so they would get the sidebar and tables (option A). The decision says “a tablet gets the widened phone layout”, which points to option B: the dock and card rows at any tablet width. Which one? (screen 8 shows both.)
- **Desktop account popover vs a Settings page.** The boards use the popover as the Settings index on desktop, the same rows as the phone’s account sheet. Keep, or also give desktop a full Settings page with the same three groups?
- **Pushed screens on desktop.** The sidebar keeps the module’s place lit (Classes for Class 7 B) and the page shows “‹ Classes”; the dock’s main action (“Take attendance”) moves to the header. Confirm.

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p4 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-4-navigation && node docs/design/wave-5/prototypes/_build/readme.mjs p4
```

All names, schools, amounts and dates are invented sample data.
