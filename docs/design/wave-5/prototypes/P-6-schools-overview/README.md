# P-6 · Schools overview (wave 5)

| | |
| --- | --- |
| **Status** | Draft for owner review (round 2: existing desktop list pages kept). Nothing is built from it until the owner approves. |
| **Canvas** | [P-6 · Schools overview (wave 5)](https://claude.ai/artifact/CCfT9DtAqu2zEUpeF4X9YH) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-6 · Schools overview For an organization admin with two or more schools: one page under **/schools** with a status line per school, the phone Schools hub of HIG §11.7 widened (Q5: “yes, the hub, widened”; late, in S6). Until it ships the old **/schools** → Settings › Organization redirect stays. An admin with one school never sees it. **One row per school**, needs you first: attendance with the Today rule (“212 of 598 marked · 14 of 40 classes” until every class has marked, then “93% present”; Q7), the classes-marked ring, the last school days as a sparkline with today’s point only when complete, fees paid by value (L-3), and the school’s one most urgent thing. Every row opens that school. The summary line adds the schools up: 74 + 598 + 286 = 958 students, 0 + 212 + 266 = 478 marked, NPR 10.6 + 55.4 + 39.6 lakh = 1.06 crore of 3.55 crore billed (30%). **Where it lives:** on phone and tablet, the account sheet’s school row (W4-6). On desktop, the existing top bar’s school switcher: for a multi-school admin it reads “All schools” on /schools and opens /schools from any page. It is not a dock tab: five places plus the account circle need about 400 px, and a phone has 375. Suryodaya Secondary School carries the same figures as P-1 to P-5. The other two schools and the group are invented.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Schools: one row per school](boards/schools.png) | title ✓ · row y 201 | title ✓ · row y 162 | title ✓ · row y 232 |
| [2 · A school opened: its Academics overview](boards/school-academics.png) | title ✓ · row y 180 | title ✓ · row y 170 | title ✓ · row y 200 |
| [3 · The way in: the account sheet’s school row](boards/account-admin.png) | title ✓ · row y 100 | title ✓ · row y 90 | title ✓ · row y 120 |

## What each screen answers

- **1 · Schools: one row per school.** Phone and tablet: card rows with four short lines (name, attendance, fees, the most urgent thing); tablet adds the sparkline and the classes-marked ring. Desktop: the same rows as a table with a column for each. Montessori comes first: attendance was due by 10:30 and no class has marked. The account circle (phone, tablet) and the top bar’s school switcher (desktop, “All schools”) are lit because /schools is opened from there. Click Suryodaya Secondary School.
- **2 · A school opened: its Academics overview.** The row makes Suryodaya Secondary the active school and opens its Academics overview with “‹ Schools” (§11.7). The figures are the school’s own and match the Schools row: 212 of 598 marked, 14 of 40 classes. The desktop top bar’s school switcher now names the active school by its short name (§11.5: a short name wins where space is tight) and opens /schools again.
- **3 · The way in: the account sheet’s school row.** A multi-school admin’s account sheet (popover on desktop) starts with the active school; “Switch school” opens /schools (W4-6). On desktop the top bar’s school switcher does the same job. The rest of the sheet is P-4’s: You, This school, Organization.

## Calls the docs don't cover (asked on #780)

- **Where /schools lives.** §11.7 makes Schools a tab, but five places plus the account circle need about 400 px and a phone has 375. The boards open it from the account sheet’s school row (W4-6) and, on desktop, from the existing school switcher in the top bar. Confirm, or should a multi-school admin’s dock drop a place?
- **Opening a school.** Following §11.7, a row makes that school active and opens its Academics overview with “‹ Schools” (screen 2). Should it open that school’s Today instead?
- **Group figures.** The boards add up students, students marked and fees paid across schools. Should the group page also show one Owed figure, or is that per school only?

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p6 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-6-schools-overview && node docs/design/wave-5/prototypes/_build/readme.mjs p6
```

All names, schools, amounts and dates are invented sample data.
