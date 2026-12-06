# P-6 · Schools overview (wave 5)

| | |
| --- | --- |
| **Status** | Round 3, for owner review. It follows two independent reviews ([`review-round-3.md`](../../review-round-3.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-6 · Schools overview (wave 5)](https://claude.ai/artifact/CCfT9DtAqu2zEUpeF4X9YH) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-6 · Schools overview For an organization admin with two or more schools: one page under **/schools** with a status line per school, the phone Schools hub of HIG §11.7 widened (Q5). **Until it ships, the live /schools → Settings › Organization redirect stays.** An admin with one school never sees it. **One row per school**, needs you first: attendance by the Today rule (“212 of 598 marked · 14 of 40 classes” until every class has marked, then “93% present”), the classes-marked ring, the last 7 school days as a labelled sparkline (today’s point only when complete), fees paid by value, and the school’s one most urgent thing. Only a needs-you item is coloured. Every row opens that school. The summary line adds up: 74 + 598 + 286 = 958 students; 0 + 212 + 266 = 478 marked; NPR 10.6 + 55.4 + 39.6 lakh = 1.06 crore of 3.55 crore billed (30%). **The way in:** the top bar’s school switcher is a menu on desktop and tablet (round 3): search, “All schools” (opens /schools), then each school. On the phone it is the account sheet’s school row (W4-6). Not a dock tab: five places plus the account circle need about 400 px, and a phone has 375. Module badges are hidden on /schools, because they count one school’s work. **Known gap:** past 10 schools the rows need paging or grouping; the switcher menu scrolls and its search filters. Not drawn. Suryodaya Secondary School carries the same figures as P-1 to P-5. The other two schools and the group are invented.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Schools: one row per school](boards/schools.png) | title ✓ · row y 201 | title ✓ · row y 190 | title ✓ · row y 232 |
| [2 · The school switcher is a menu](boards/switcher.png) | – | title ✓ · row y 190 | title ✓ · row y 232 |
| [3 · A school opened: its Academics overview](boards/school-academics.png) | title ✓ · row y 180 | title ✓ · row y 154 | title ✓ · row y 156 |
| [4 · Phone: the account sheet’s school row](boards/account-admin.png) | title ✓ · row y 100 | title ✓ · row y 118 | title ✓ · row y 120 |

## What each screen answers

- **1 · Schools: one row per school.** Phone and tablet: card rows with four short lines (name, attendance, fees, the most urgent thing); tablet adds the labelled sparkline and the classes ring. Desktop: the same rows as a table. Montessori comes first: attendance was due by 10:30 and no class has marked, so it is the only coloured item. The switcher reads “All schools”; no module badges here. Click Suryodaya Secondary School.
- **2 · The school switcher is a menu.** Desktop and tablet: the switcher in the top bar always has a chevron and opens a menu: Find a school, All schools (this page), then each school by its full name. Picking a school makes it active and opens its Academics overview. The phone reaches the same through the account sheet (screen 4).
- **3 · A school opened: its Academics overview.** The row makes Suryodaya Secondary the active school and opens its Academics overview with “‹ Schools” (§11.7). The figures are the school’s own and match its row: 212 of 598 marked, 14 of 40 classes. The switcher names the school by its short name, never truncated, and opens the menu again.
- **4 · Phone: the account sheet’s school row.** A multi-school admin’s account sheet starts with the active school; “Switch school” opens /schools (W4-6). Desktop and tablet show the same account menu as a popover from the avatar.
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
| Schools the admin can open | `useSchoolChoices` → `/schools?tenantId=` | Exists |
| Per-school figures | `useSchoolPulses` runs each school's Today reads, 4 at a time, up to `HUB_FIGURES_MAX = 10` | Derivable up to 10 schools; an organization summary read is a backend ask beyond that |

## Calls the docs don't cover (asked on #780)

- **Opening a school.** Following §11.7, a row makes that school active and opens its Academics overview with “‹ Schools” (screen 3). Should it open that school’s Today instead?
- **Group figures.** The boards add up students, students marked and fees paid across schools. Should the group page also show one Owed figure, or keep it per school?
- **More than 10 schools.** Page the rows, or group them (by region)? The boards stop at 3.

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p6 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-6-schools-overview && node docs/design/wave-5/prototypes/_build/readme.mjs p6
```

All names, schools, amounts and dates are invented sample data.
