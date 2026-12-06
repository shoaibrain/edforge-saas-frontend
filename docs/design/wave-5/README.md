# Wave 5 design: one product on phone, tablet and desktop

Clickable prototypes that gate the implementation sprints of #780: screen pruning, and one UX across phone, tablet and desktop. These are design artifacts only, with no product code. Nothing here is built until the owner approves it.

| Prototype | Gates | Folder | Status |
| --- | --- | --- | --- |
| P-8 New-year planner with writes | S4 (live by 2027-03-15) | [`prototypes/P-8-year-planner/`](prototypes/P-8-year-planner/README.md) | Round 3, for review |
| P-1 Home = Today, widened | S5 (D3, Q7, L-2) | [`prototypes/P-1-home-today/`](prototypes/P-1-home-today/README.md) | Round 3, for review |
| P-2 List board: Students, Payments and Staff | S5 (D4, L-5) | [`prototypes/P-2-list-board/`](prototypes/P-2-list-board/README.md) | Round 3, for review |
| P-3 Module overviews | S6 (L-1…L-4, D1, Q3) | [`prototypes/P-3-module-overviews/`](prototypes/P-3-module-overviews/README.md) | Round 3, for review |
| P-4 Navigation grammar and tablet breakpoint | S6 (D1, Q3, “New: tablet”, L-4) | [`prototypes/P-4-navigation/`](prototypes/P-4-navigation/README.md) | Round 3, for review |
| P-5 Roll call and marks | S6 (Q6, Q7) | [`prototypes/P-5-roll-call-and-marks/`](prototypes/P-5-roll-call-and-marks/README.md) | Round 3, for review |
| P-6 Schools overview | S6 (Q5, W3-I, HIG §11.7) | [`prototypes/P-6-schools-overview/`](prototypes/P-6-schools-overview/README.md) | Round 3, for review |

P-7 is not drawn: it waits for #768 (P10 portals).

Round 3 follows two independent reviews. One was a UX review; the other was a platform and engineering review against the live code. Every finding and its outcome is recorded in [`review-round-3.md`](review-round-3.md).

## Breakpoints: the shell per width (as the app does today)

| Width | Example | Shell | List pages | Edits |
| --- | --- | --- | --- | --- |
| Under 768 | Phone 375 portrait | Glass dock: Level 1 places plus the account circle; Level 2 with a lead circle back to Today; pushed screens with back plus the main action | Compact list: summary line, filter sheet, card rows, “Show 25 more” | Sheets |
| Under 768, landscape | Phone 812 × 375 | 44 px top bar with the places as inline tabs (`useShellLayout` phone-landscape) | Compact list | Sheets |
| 768–1023 | Tablet 820 portrait, iPad 1024 portrait | Top bar (compact school switcher beside the breadcrumb, avatar) plus 68 px icon rail with the same places and badges | Desktop list page with fewer columns; secondary actions behind **More** | Side panels |
| 1024 and up | Desktop 1280, tablet 1180 landscape | Top bar (school switcher menu, breadcrumb, avatar menu) plus 240 px sidebar | Desktop list page | Side panels |

These rules apply at every width:

- Touch targets are 44 px on phone and tablet.
- On tablet and desktop, the breadcrumb replaces the in-page back link, and a pushed screen's main action moves to the header.
- The page title is visible in every frame. The first data row sits above the fold at 1280×800 and 820×1180; each prototype's README lists the measured y.
- The boards draw phone 375, tablet 820 and desktop 1280. P-4 adds tablet landscape 1180.

## Navigation by persona (a change from today's single sidebar)

The sidebar, rail and dock show the role's own places. Today, every role gets one sidebar with items hidden. **Home is renamed Today.**

| Persona | Level 1 places | Inside a module | Badges (= what Needs you lists) | Account menu |
| --- | --- | --- | --- | --- |
| Organization admin | Today · Academics · People · Finance; Calendar, Settings | ← Today, Overview + 3 places, setup group | Academics 26 (classes not marked), People 6 (can't sign in), Finance 46 (accounts late) | You · This school · Organization |
| Principal | Today · Academics · People; Calendar, Settings | Same as admin; no Finance | Academics 26, People 1 (leave to decide) | You · This school |
| Teacher | Today · Classrooms · Students; Calendar, Settings | None | Classrooms 1 (roll call not taken) | You |
| Accountant | Today · Payments · Student accounts (dock: “Accounts”); Also in Finance: Invoices, Agreements, Credit notes, Fee structures; Calendar, Settings | None | Student accounts 46, Payments 2 (may be paid twice) | You |

Module places and their lit items:

- **Academics:** Overview, Students, Classrooms, Exams. The Setup group holds School year, Periods and bells, Grades and classes, and Rooms and departments.
- **Finance:** Overview, Payments, Invoices, Student accounts. The Configuration group holds Fee structures and Discount rules.
- **People:** Overview, Staff, Leave, Attendance. The Access group holds Users & access and Roles.

A pushed screen keeps its place lit; for example, Class 7 B lights Classrooms. Links that are not places light Overview: Curriculum and Agreements, which open from their overview.

When `/schools` is open (P-6), module badges are hidden: they count one school's work, and that page covers the whole group.

The account menu's You group always has Profile, Preferences (Appearance, Language) and Sign-in.

## Glossary: one meaning per word

| Word | Meaning | Figure in the boards |
| --- | --- | --- |
| **Owed** | This year's open invoices: not due + late | NPR 1.85 crore (1.52 crore not due + 32.6 lakh late) by 341 of 598 children |
| **Late** | An invoice past its due date, by any number of days. Ages: 1–30, 31–60, 60+ | 32.6 lakh on 46 accounts (12.0 + 8.4 + 12.2 lakh); 12 accounts 60+ days |
| **Previous dues** | Balances from before EdForge, always shown apart from Owed | NPR 4.1 lakh on 18 accounts |
| **Paid so far** | Collected ÷ billed, by value | 23%: 55.4 lakh of 2.40 crore |
| **Marked** | A class whose roll call is saved. No attendance percentage is shown until every class has marked | 212 of 598 students · 14 of 40 classes |
| **Roll call not taken** | The daily roll call, taken by the class teacher, is not saved yet. There are no per-period “taken” pills | Class 7 B at 10:30 |
| **Can't sign in** | Login state: no login, or invited and not joined | 6 (4 invited, 2 no login) |
| **Away / On leave** | Presence today | 3 (Prem Ojha and Gopal Bista sick, Durga Kunwar casual) |
| **Classrooms** | The place name for every role | Teacher's “Classes” is renamed |
| **Student accounts** | The Finance place; the phone dock's short label is “Accounts” | 598 enrolled |
| **Take a payment** | The one name for the payment action | Everywhere |
| **Users & access** | The one name for the People › Access page | Everywhere |

Words that are no longer used anywhere:

- “Overdue more than 30 days”
- “Not taken” (use “Not marked”)
- “Cheques to deposit”, which had no data source

BS month spellings: Baishakh, Jestha, Asar, Shrawan, Bhadra, Ashwin, Kartik, Mangsir, Poush, Magh, Falgun, Chaitra.

## Lists: paging, rows and URL state

- **Paging:** the live Students and Payments pages load every page, then filter and count on the device. Wave 5 keeps that. Server paging and totals are a backend dependency, not part of these designs.
- **Page size:** 25 rows by default everywhere (25 / 50 / 100).
- **Rows:**
  - On tablet and desktop, a row click opens Quick look **in the page**, as the live pages do (`?sel=`; click the row again or press Esc to close). It is never a panel over the page:
    - At 1280 and up, it is a card beside the table (384 px on Students, 400 px on Payments) that stays in view as the list scrolls. While it is open, the table drops its secondary columns.
    - Below 1280, it is a card in the page flow. Students puts it above the table and Payments after the list; one rule for both is an open question.
    - The card's footer link (Open profile, Open the receipt) goes to the full record.
  - A checkbox selects a row without opening it. The selection bar (`SelectionContextBar`) shows the count and the bulk actions. The header checkbox selects the rows on this page, then offers “Select all”.
  - The phone pushes the record and has no bulk selection.
- **Filters:**
  - The phone sheet and the desktop pills and flags offer the same filters.
  - While a flag filters, the All preset is not lit.
  - The sorted column shows a sort arrow.
  - Group rows are dropped when fewer than 25 rows show.
- **URL keys** are the live ones and are the same on every width, so crossing 768 px keeps the state:
  - Students (`students-search.ts`): `q`, `grade`, `check` (the To check flags), `status`, `group=family`, `tab`, `sel`.
  - Payments (`finance/search.ts`): `year`, `month`, `method`, `grade`, `by`, `sort`, `flag`, `q`, `sel`, `page`, `size`.
  - Staff (`people/search.ts`): `q`, `chip`, `flag`, `job` (the Role pill), `login`, `sort`, `view`, `sel`. Staff uses “Show N more” today (`shown`); the boards give it the 25-row pager like every other list. This is a deliberate change.
  - Student accounts (`finance/search.ts`): `q`, `chip`, `flag`, `grade`, `sort`, `group`, `sel`, `page`, `size`.
  - The phone's filter sheet writes `filters` on every list.

## How every prototype is shown

- **Three frames per screen:** phone 375×812, tablet 820×1180, desktop 1280×800.
- **Tokens** are the approved round-1 phone tokens ([`../edforge-phone-experience.md`](../edforge-phone-experience.md) §3).
- **Sample data only:** invented names, schools, NPR amounts and Bikram Sambat dates. Today in the boards is Sunday 21 Mangsir 2083 (6 Dec 2026).

## Where to review

- The private Design canvas linked in each README (comments go there).
- `index.html` in each folder: a self-contained clickable page with a Phone / Tablet / Desktop / All three switch.
- The PNG boards in each `boards/` folder.

## Sources

`prototypes/_build/` generates everything from one source per prototype (`p8.mjs`, `p1.mjs` … `p6.mjs`):

- **Outputs:** the canvas artboards, `index.html`, the boards and the fold measurements.
- **Shared sources:**
  - `shared.mjs` holds the sample figures; every figure is derived from one table, `F`.
  - `kit.mjs` holds the tokens, icons, dock, icon rail, desktop shell and list primitives.
  - `overviews.mjs` and `nav.mjs` hold the screens more than one prototype draws.
- **Checks:** `node checks.mjs` asserts that the parts add up to their wholes: grades to 598, owed to not due + late, month strip to paid so far, staff to working + away. Run it before publishing.
