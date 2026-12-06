# P-6 · Schools overview (wave 5)

| | |
| --- | --- |
| **Status** | Round 4, for owner review: rebaselined against production ([`review-round-4.md`](../../review-round-4.md), [`baseline/`](../../baseline/README.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | [P-6 · Schools overview (wave 5)](https://claude.ai/artifact/CCfT9DtAqu2zEUpeF4X9YH) (private Design canvas; press Play on “Start here”) |
| **Clickable HTML** | [`index.html`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [`boards/`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

P-6 · Schools overview For an organization admin with two or more schools: one page under **/schools** with a status line per school, the phone Schools hub of HIG §11.7 widened (Q5). **Until it ships, the live /schools → Settings › Organization redirect stays.** An admin with one school never sees it. **One shape on every width (round 4):** production has a real Schools hub on the phone, while desktop redirects /schools to Settings › Organization. Proposed: the hub on every width, opened from the switcher; Organization stays in Settings for schools and admins. **The group band (owner’s T shape):** header row (the group, 3 schools in 3 districts, each named, L-25), a strip with one tile per school, and four columns: Students 532, Attendance 299 of 532 marked, Fees paid 30% of NPR 3.76 crore, Needs you 2. **One row per school**, needs you first: attendance by the Today rule (“113 of 272 marked · 4 of 10 classrooms” until every classroom is taken, then “93% present”), the classrooms-taken ring, the last 7 school days as a labelled sparkline (today’s point only when complete), fees paid by value, and the school’s one most urgent thing. Only a needs-you item is coloured. Every row opens that school. The band adds up: 74 + 272 + 186 = 532 students; 0 + 113 + 186 = 299 marked; NPR 10.6 + 61.0 + 39.6 lakh = 1.11 crore of 3.76 crore billed (30%). **Suryodaya Secondary’s fees are Finance’s own figures** (61.0 lakh of NPR 2.61 crore, 23%), not a separate computation (L-21). The group belongs to PABSON; no foreign education authority appears (L-26). **The way in:** the top bar’s school switcher is a menu on desktop and tablet (round 3): search, “All schools” (opens /schools), then each school. On the phone it is the account sheet’s school row (W4-6). Not a dock tab: five places plus the account circle need about 400 px, and a phone has 375. Module badges are hidden on /schools, because they count one school’s work. **Known gap:** past 10 schools the rows need paging or grouping; the switcher menu scrolls and its search filters. Not drawn. Suryodaya Secondary School carries the same figures as P-1 to P-5. The other two schools and the group are invented.

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by `_build/shoot.mjs`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
| [1 · Schools: the group band, then one row per school](boards/schools.png) | title ✓ · row y 136 | title ✓ · row y 154 | title ✓ · row y 156 |
| [2 · The school switcher is a menu](boards/switcher.png) | – | title ✓ · row y 154 | title ✓ · row y 156 |
| [3 · A school opened: its Academics overview](boards/school-academics.png) | title ✓ · row y 180 | title ✓ · row y 154 | title ✓ · row y 156 |
| [4 · Phone: the account sheet’s school row](boards/account-admin.png) | title ✓ · row y 100 | title ✓ · row y 72 | title ✓ · row y 74 |

## Today in production, and what changed

Each screen sits beside the matching production board from [`baseline/`](../../baseline/README.md) (captured on the internal-dev test tenant as the organization admin; names masked). L-numbers are the live findings in the baseline README, §3.

| Screen | Today boards | Closes | What changed and why |
| --- | --- | --- | --- |
| 1 · Schools: the group band, then one row per school | [phone/19-schools.jpg](../../baseline/phone/19-schools.jpg), [desktop/18-schools-redirect-org.jpg](../../baseline/desktop/18-schools-redirect-org.jpg) | L-21, L-25, L-26 | Production: the phone hub shows fees “39.6 lakh of 3.0 crore” while desktop Finance says 2.62 crore billed for the same school and year (L-21); desktop redirects to Organization, which says “17 schools in 6 districts” above a table of “No district” (L-25) and lists a US education authority on a PABSON tenant (L-26). Proposed: one hub on every width; each school’s fees are Finance’s figures; every school has its district and the header counts them; the group’s association is PABSON. |
| 2 · The school switcher is a menu | [desktop/18-schools-redirect-org.jpg](../../baseline/desktop/18-schools-redirect-org.jpg) | – | Production desktop sends /schools to Settings › Organization. Proposed: the switcher menu’s “All schools” opens the hub. |
| 3 · A school opened: its Academics overview | [phone/02-academics.jpg](../../baseline/phone/02-academics.jpg), [desktop/02-academics.jpg](../../baseline/desktop/02-academics.jpg) | L-22 | Production’s Academics overview has no way back to the group. Proposed: “‹ Schools”, and the same figures as the school’s row. |
| 4 · Phone: the account sheet’s school row | [phone/16-settings.jpg](../../baseline/phone/16-settings.jpg) | – | Production’s phone Settings has no school switch. Proposed: the active school heads the account sheet, and “Switch school” opens /schools. |

## What each screen answers

- **1 · Schools: the group band, then one row per school.** The band first: the group, its districts, a tile per school, and four figures that add up from the rows. Then phone and tablet: card rows with four short lines (name, attendance, fees, the most urgent thing); tablet adds the labelled sparkline and the classrooms ring. Desktop: the same rows as a table. Montessori comes first: attendance was due by 10:30 and no classroom is taken, so it is the only coloured item. The switcher reads “All schools”; no module badges here. Click Suryodaya Secondary School.
- **2 · The school switcher is a menu.** Desktop and tablet: the switcher in the top bar always has a chevron and opens a menu: Find a school, All schools (this page), then each school by its full name. Picking a school makes it active and opens its Academics overview. The phone reaches the same through the account sheet (screen 4).
- **3 · A school opened: its Academics overview.** The row makes Suryodaya Secondary the active school and opens its Academics overview with “‹ Schools” (§11.7). The figures are the school’s own and match its row: 113 of 272 marked, 4 of 10 classrooms taken. The switcher names the school by its short name, never truncated, and opens the menu again.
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
- **One shape.** The hub replaces the desktop redirect to Settings › Organization, so /schools is the same page on every width. Agreed?
- **More than 10 schools.** Page the rows, or group them (by region)? The boards stop at 3.

## Rebuild

```bash
node docs/design/wave-5/prototypes/_build/build.mjs p6 && node docs/design/wave-5/prototypes/_build/shoot.mjs P-6-schools-overview && node docs/design/wave-5/prototypes/_build/readme.mjs p6
```

All names, schools, amounts and dates are invented sample data.
