# EdForge phone experience: the glass dock, lean headers, Today per role and one data view

| | |
| --- | --- |
| **Status** | Approved by the owner on 4 Dec 2026, after prototype round 1 on the design canvas. Binding for epic #756. |
| **Boards** | [`mobile-prototypes/phone-shell/`](mobile-prototypes/phone-shell/README.md): 31 renders at 375 × 812 plus sources. |
| **Evidence** | `docs/reviews/production-spike-2026-12-04.md` (branch `docs/production-spike-2026-12-04`): SH-1 to SH-6, T-1 to T-7, A-1 to A-5, C-2, E-2, CU-1, F-1, F-2, PE-1, X-4, X-5, N-1. |
| **Supersedes** | In [`edforge-apple-hig-system.md`](edforge-apple-hig-system.md): the portrait tab bar of §1.3 and §10.3, the Today header ("Today · Sun, 15 Mangsir" and the school button), and the module section sheet of §1.3. Everything else in that spec still holds, including its rules on one tint for selection, sheets, 44 pt targets, plain words and the request budget. |
| **Scope** | Phone portrait, 375 × 812 and up to 767 px wide. Landscape keeps today's inline bar. Tablet and desktop are unchanged; desktop gets its own round, starting with the sticky table toolbar (§6.5). |

**Contents**

1. [What changes and why](#1-what-changes-and-why)
2. [How the owner designs](#2-how-the-owner-designs)
3. [Visual language](#3-visual-language)
4. [The dock](#4-the-dock)
5. [Page frame and headers](#5-page-frame-and-headers)
6. [Screens](#6-screens)
7. [What already exists to build on](#7-what-already-exists-to-build-on)
8. [Phases](#8-phases)
9. [Decisions for the owner](#9-decisions-for-the-owner)
10. [Visual parity check](#10-visual-parity-check)
11. [Data and request budget](#11-data-and-request-budget)

---

## 1. What changes and why

| Was (production, `0cbe2b90`) | Now | Spike |
| --- | --- | --- |
| Flat opaque dock with five equal 75 px items and permanent labels. Active is shown only by tint. No badges. | A floating glass capsule. It is icon-led, and only the active tab is labelled. Press and hold names any tab. Badges show the Needs you counts. It condenses when you scroll down and returns when you scroll up. Account is its own circle. | SH-1 |
| Today opens with "Friday, 19 Mangsir 2083" and "‹school› ›", taking 76 px before content. | No date line and no school switcher. A 28 pt "Today", then swipeable cards. | SH-2 |
| One static hero card; "1 of 10 classes marked" next to "See the 9 classes". | A set of cards chosen and ordered per role. One denominator per figure, and the button matches it. | T-1, T-3 |
| "Also now" rows of 3 to 5 lines of prose. | Needs you rows of one line each, an icon chip and a chevron. | T-4 |
| Two title styles across sibling hubs; "+" on its own 50 px row. | One lean large title on every root screen, collapsing into one compact glass bar. | SH-3, ST-1 |
| Module sections only behind a title chevron, mixed with four setup rows. | Inside a module the dock carries the module's four places. Setup lives in Settings in the account sheet, grouped by module. | SH-4, Y-5 |
| Opening a classroom shows a blank page for about 1 s under the parent's title. | A pushed screen has its own title and back in its first frame; the dock shows back plus the one action. | SH-5 |
| Toasts cover the bottom action bar. | Toasts sit above the dock or action bar, never over it. | SH-6 |
| Unmarked grades show 0 %. | Unmarked grades say "Not taken". | A-1 |
| 116 subject × section rows sorted by subject; two statuses per exam row. | Classes are grade sections grouped by what needs doing; exams are grouped by stage with one status each. | C-2, E-2 |
| A 7,000 to 12,000 px curriculum dashboard on the phone. | Curriculum is a tile on the Academics overview and opens as a plain list. | CU-1 |
| Lists each invent their own search and filter row. | One data view for every list: search, a filter button beside it, a filter sheet, removable chips, a sticky toolbar, an honest empty state. | SH-3, ST-1 |
| "Coming soon" cards and helper paragraphs. | Neither. | X-4, X-5 |

## 2. How the owner designs

These are the owner's calls in the round-1 review and in earlier rounds (HIG spec §10.4 and §11), written as principles. Use them when the boards do not answer a question, and raise the question on the epic rather than guessing.

1. **Native, not responsive.** The phone should feel like a well-made iOS app (the references were Instagram and WhatsApp), not a desktop page that reflows. Floating materials, translucency and blur are welcome where they carry meaning.
2. **Lean.** Every pixel of chrome must earn its height. The owner sent back the first headers as "too bulky". Remove what the user does not need to be reminded of: the date, the school they are already in, helper paragraphs, flat slabs.
3. **Content first, chrome recedes.** Navigation gets out of the way while you read (the dock condenses) and comes back the moment you reach for it (scroll up, reach the top, tap).
4. **Icon-led, with just enough words.** Icons carry navigation. The active place is named; any other can be named on request (press and hold). Never icon-only with no way to learn the name.
5. **Intelligent but deterministic.** Context-aware is good: the dock adapts to the module and the pushed screen. Guessing is not. Everything is a pure function of route, module and persona, so the same place always looks the same.
6. **Persona first.** An admin sees every module; a teacher needs far less and must get a much simpler app, not the admin app with things hidden. Order content by what matters to the role today.
7. **Configuration is not navigation.** Setup, school switching and preferences live in the account sheet and Settings, never in daily paths.
8. **One pattern, everywhere, exactly.** When a pattern is right (the list data view, the dock levels), every page uses it precisely the same way. Uniformity is a feature: no page-local variants.
9. **Persistent affordances.** What you use constantly stays in reach: search and filters pin under the title, and the dock is always one gesture away.
10. **Colour with meaning.** Brand teal for selection and the lead card, the brand crayons for area icon chips and Today cards, and red, amber and teal for status. Never decoration.
11. **Honest and plain.** Real words, one denominator, no "Coming soon", no pilot bias, Bikram Sambat dates, generic sample data.
12. **Evidence-led.** Every change ties back to an observed problem (the spike IDs). Write the "why" next to the "what".
13. **Exactness.** What ships must look exactly like what was approved. Differences are bugs unless recorded as a decision (§9).
14. **Review before build.** The owner reviews prototypes and comments before anything is implemented. A gap found during the build comes back to the owner as a question, with a board if it is visual.

## 3. Visual language

### 3.1 Token map

The prototype was drawn with the EdForge design-system artifact ("Daylight" and "Dusk"). Build with production tokens. Where production has no token yet, P0 adds one.

| Prototype role | Light / dark in the boards | Production token | Note |
| --- | --- | --- | --- |
| Page (grouped) background | `#f3faef` / `#141d1b` | `--background-primary` | Production light is `#F2F4F3`. See decision D7. |
| Cells, cards, sheets | `#ffffff` / `#1a2522` | `--background-secondary` | |
| Search field, inset, neutral chip | `#ecf5ec` / `#22302c` | `--background-tertiary` | |
| Text: primary, secondary, tertiary | `#1d3533` `#4e6663` `#5b6f6c` / `#e4ede8` `#b8c7c0` `#93a69e` | `--text-primary`, `--text-secondary`, `--text-tertiary` | |
| Hairline between rows | `#d6e6da` / `#2c3b37` | the existing divider (`--border-primary` at 15 %) | 0.5 px |
| Selection, links, primary button, focus | `#2b6f7a` / `#5fb0b5` | `--tint` | |
| Active tab pill, selected chip | `#d9ece6` / `#1c3537` | `--tint-soft` | |
| Text on the active pill and chips | `#214946` / `#a9dadd` | `--tint-ink` | |
| Area chips and Today cards | crayon teal, violet, gold, orange, blue, red | `--crayon-<hue>`, `--crayon-<hue>-soft`, `--crayon-<hue>-ink` | Already in `packages/theme/src/base.css`. |
| Status pills and values | ok, warn, bad, info | `--state-success-*`, `--state-warning-*`, `--state-danger-*`, `--state-info-*` (`-bg`, `-fg`) | |
| Badge fill | `#b4443f` / `#d0605a`, white text | **new** `--badge-bg` | White on it ≥ 4.5:1. |
| Glass material | `rgba(255,255,255,.66)` / `rgba(30,43,40,.62)` | **new** `--material-glass` | Used with `backdrop-filter: blur(22px) saturate(180%)`. |
| Glass edge | `rgba(29,53,51,.12)` / `rgba(228,237,232,.12)` | **new** `--material-glass-edge` | 0.5 px border. |
| Floating shadow | `0 10px 30px rgba(29,53,51,.18), 0 1px 3px rgba(29,53,51,.08)` / `0 12px 34px rgba(0,0,0,.5)` | **new** `--shadow-float` | |
| Lead card gradient | `linear-gradient(140deg, #24626c 0%, #2b6f7a 45%, #3f8e94 100%)` | **new** `--brand-gradient` | Only on the first Today card. |
| Sheet scrim | `rgba(10,20,18,.38)` | existing overlay token at that alpha | |

Where `backdrop-filter` is unsupported, `--material-glass` falls back to the solid `--background-secondary` at 94 %. Under "reduce transparency" (`prefers-reduced-transparency`), use the solid fallback.

### 3.2 Type

Inter for everything on staff screens. Fraunces only in the portal concepts (§6.9). Tabular figures for every number.

| Role | Size / line height | Weight | Notes |
| --- | --- | --- | --- |
| Large title (root screens) | 28 / 34 | 700 | letter-spacing −0.02em |
| Pushed screen title | 26 / 32 | 700 | over a 13 / 600 secondary line ("Grade 7 · you teach Science") |
| Compact bar title | 17 | 600 | centred |
| Section heading | 20 | 700 | letter-spacing −0.01em |
| Today card figure | 32 / 38 | 700 | −0.02em, tabular |
| Tile figure | 26 / 30 | 700 | |
| Stat figure | 22 / 28 | 700 | |
| Body, row title, chip in a sheet | 15 | 400 / 500 | |
| Active tab label | 15 | 600 | |
| Card caption | 14 / 19 | 400 | always two lines high |
| Row subtitle, list section header, tile label | 13 | 400 / 600 | |
| Pill, badge | 12 / 11 | 600 / 700 | |
| Search placeholder | 16 | 400 | 16 so iOS does not zoom |

### 3.3 Spacing, radius, size

| Thing | Value |
| --- | --- |
| Side margin | 16 |
| Grouped list | radius 16; rows min 52 (56 with a subtitle or avatar); padding 8 / 14; gap 12; 0.5 px hairline between rows |
| Icon chip in a row | 30 × 30, radius 8, crayon fill, white 16 px icon at stroke 2.2 |
| Avatar in a row | 36 circle, `--background-tertiary`, initials 13 / 700 |
| Today card | 280 × 212, radius 26, padding 16 16 14, gap 12, scroll snap to start, the next card peeks |
| Today card chip | 32 × 32, radius 10 |
| Today card button | 44 high, radius 22, padding 0 16, 15 / 600 |
| Page dots | 7 px; the active one 18 px wide in `--tint`; gap 6 |
| Overview tile | two columns, gap 12; min 128 high, padding 14, radius 20 |
| Stat card | padding 14, radius 20 |
| Search field | 44 high, radius 12 |
| Filter button | 44 × 44, radius 12 |
| Section heading margins | 24 above (18 for the first), 8 below |
| List section header | margin 18 32 6 |
| Status pill | padding 4 9, fully rounded |
| Every target | ≥ 44 × 44 (chips: 32 visible inside a 44 hit area) |

### 3.4 Motion

| What | How |
| --- | --- |
| Dock condense and return | `max-width` and `padding` 340 ms `cubic-bezier(.2,.8,.2,1)`; `opacity` 220 ms ease; capsule `translateY(4px)` when condensed |
| Account circle when condensed | fades out and scales to 0.6 over 250 to 300 ms |
| Compact bar and sticky toolbar | background and hairline fade in over 200 ms |
| Page dots | width and colour 250 ms |
| Reduced motion | no transitions; states switch instantly |

There is no motion the user did not cause, and nothing animates on load.

## 4. The dock

Board refs: D1 to D8. Replaces the portrait `TabBar` in `apps/shell/src/components/layout/TabBar.tsx`.

### 4.1 Anatomy

- **Placement:** `position: absolute` over the content at the bottom; padding 0 10 28 (28 clears the home indicator, so use `max(28px, var(--safe-bottom))`); a row with gap 10, items centred vertically. The content scrolls underneath, with 128 px bottom padding so the last row can clear it.
- **Capsule:** padding 4, gap 2, radius 30, `--material-glass` with blur, 0.5 px `--material-glass-edge`, `--shadow-float`.
- **Tab, inactive:** min 46 wide, padding 0 11, 50 high, `--text-secondary`, 24 px icon at stroke 1.9, label hidden (`max-width: 0`).
- **Tab, active:** a `--tint-soft` pill, radius 26, padding 0 12, 50 high (44 when condensed), gap 6, `--tint-ink`, icon at stroke 2.3, label 15 / 600 shown. It carries `aria-current="page"`.
- **Badge:** 18 high, min 18 wide, padding 0 5, radius 9, `--badge-bg`, white 11 / 700, a 2 px ring in `--background-secondary`. It sits at the top right of the icon (top −7, left 14). It is not shown on the active tab.
- **Account circle:** 54, glass, pushed to the right edge (`margin-left: auto`). It holds a 40 px `--tint-soft` disc with the person's initials in `--tint-ink` 14 / 700. It opens the account sheet (§6.6) and is a button, not a tab.
- **Lead circle (module level and pushed screens):** 54, glass, a 24 px chevron-left at stroke 2.2.
- **Width check at 375:** four tabs with "Academics" or "Attendance" active, plus a 54 circle, fit in 355 px. Do not grow the paddings.

### 4.2 Levels: a pure function of route, module and persona

`deriveDock(pathname, search, persona, counts) → DockModel` lives next to `phone-persona.ts` and is unit-tested like it. It never reads history, scroll position or usage.

| Persona | Route | Dock | Board |
| --- | --- | --- | --- |
| Admin, principal | `/home` | **Level 1:** Today, Academics, People, Finance, and the account circle | D1 |
| Admin, principal | `/academics`, `/academics/students…`, `/academics/classrooms` (list), `/academics/exams…`, `/academics/curriculum…` | **Level 2:** lead circle, then Overview, Students, Classes, Exams. Curriculum counts as Overview. | A1 to A3, D6 |
| Admin, principal | `/finance`, `/finance/payments…`, `/finance/invoices…`, `/finance/accounts…` | **Level 2:** lead circle, then Overview, Payments, Invoices, Accounts | D5, F1, F2 |
| Admin, principal | `/people`, `/people/staff…`, `/people/leave…`, `/people/attendance` (the day list) | **Level 2:** lead circle, then Overview, Staff, Leave, Attendance | E1, E2 |
| Teacher (also counselor, nurse) | any non-pushed route | **Level 1:** Today, Classes (`/academics/classrooms`), Students (`/academics/students`), and the account circle. There is no module level. | T3, A5, A6 |
| Accountant | any non-pushed route | **Level 1:** Today, Payments (`/finance/payments`), Accounts (`/finance/accounts`), and the account circle | T4, F3 |
| Any | a pushed record screen (e.g. `/academics/classrooms/$id` without `mode`) | **Pushed:** lead circle (back), the screen's primary action as a pill (flex 1, 56 high, radius 28, `--tint`, 17 / 600, leading icon), and at most one secondary circle | D7 |
| Any | a task screen (`isTaskScreen`, unchanged) or the keyboard is open | hidden; the screen's own bottom bar shows | — |

Rules:

- **The active tab** is the place whose route is the longest prefix of the current path. Any route under a module that is not one of its four places makes Overview active.
- **The lead circle** goes to `/home` on Level 2 and back on a pushed screen. Press and hold it on Level 2 to open the module switcher: a glass menu above it (radius 22, 212 wide, 44 px items with 28 px crayon chips) listing Today, Academics, People and Finance, filtered by permission.
- **Tabs pass the sidebar's ABAC filter** (`useSecureNavGroups`), as today. A role never sees a place it cannot open.
- **A pushed screen declares its primary action** through the phone-chrome slot that `MobilePageFrame` already publishes (`@edforge/config/phone-chrome`). The dock reads it and never hard-codes screens.

### 4.3 Scroll behaviour

Driven by the scroll of `#main-content`:

| State | Rule | Dock |
| --- | --- | --- |
| At rest or near the top | `scrollTop < 24` | full |
| Scrolling down | `dy > 3` | condensed: only the active tab, the capsule moves 4 px down, the account circle fades out, and an 8 px badge-coloured dot at the end of the capsule shows when another tab has a badge |
| Scrolling up | `dy < −3` | full |
| Idle mid-list | no scroll | stays as it was; returns on scroll up, at the top, or a tap on the condensed tab (decision D2) |
| Pushed screen | any | never condenses: the action stays in reach |

### 4.4 Press and hold

After 420 ms a label appears 12 px above the tab: `--text-primary` fill, `--background-primary` text, 13 / 600, padding 7 12, radius 12. It hides 900 ms after release. The tap that ends a press-and-hold does not navigate. Suppress the context menu. Screen readers get the full name and badge from `aria-label` ("People, 6 need you").

### 4.5 Badges

A badge is the count of the module's lead Needs you item. In round 1:
- Academics: classes not marked today;
- People: staff who cannot sign in;
- Finance: accounts overdue more than 30 days.

On Level 2 the badge moves to the matching place: Classes, Exams, Accounts, Invoices, Staff. A teacher's Classes shows their classes not yet marked, and an accountant's Accounts shows overdue accounts. A count of 0 shows no badge. See §11 for where the counts come from.

## 5. Page frame and headers

Board refs: every board; D3 and L4 show the collapsed state. Changes `packages/ui/src/components/hig/MobilePageFrame.tsx`.

- **Root screens:** the content starts below the safe area with the large title (28 / 34, padding 0 16 8). Nothing sits above or beside it: no date, no school, no caption line, no trailing button row.
- **Compact bar:** an overlay as tall as the safe area plus 44 (88 in the boards). It is transparent at rest. Once `scrollTop > 28` it fills with glass and a 0.5 px edge, and the title fades in centred at 17 / 600.
- **Pushed screens:** the compact bar shows "‹ {previous screen}" (17, `--tint`, a 22 px chevron at stroke 2.4, 44 high) from the first frame. The page's title (26 / 32) and its secondary line sit below the bar, never under it (D7). While data loads, the frame and title show at once with skeleton rows (SH-5).
- **List screens:** the list toolbar (§6.5) sticks directly under the compact bar. When stuck, the toolbar carries the glass and the hairline, and the bar above it has none, so they read as one surface (L4).
- **Toasts:** above the dock or the bottom bar, never over it (SH-6).

## 6. Screens

The copy in the boards is the copy to ship, with the data swapped for real data. Add every string to `en` and `ne` in the same PR.

### 6.1 Today (P3)

Boards: T1 to T5. Route `/home`. Replaces the `TodayHeader` title row and the hero in `apps/shell/src/components/home/phone/*` (`SchoolToday`, `TeacherToday`, `AccountantToday`).

Order on the screen:
1. The large title "Today".
2. **The card row:** cards swipe horizontally and snap. The first card uses `--brand-gradient` with white text and a white button. The rest use their crayon's soft fill and ink, with a crayon chip and a `--background-secondary` button. Page dots go below.
3. **"Needs you":** one-line rows (icon chip, text with ellipsis, chevron), each opening the place it names.
4. **The role's lower list:** "Coming up" for admin and principal, "Your day" for teacher, "Just now" for accountant.

Card sets, in order (the first card is always the brand card):

| Role | 1 (brand) | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| Admin | Attendance: "% present"; "N of M students · X of Y classes marked"; "See the K classes" | Fees today (gold): amount; "payments · overdue accounts"; Open Finance | Staff sign-ins (orange): "N staff can't sign in yet…"; Invite them | Exams (violet): "N results ready to publish"; Review | Coming up (blue): next calendar date; Open calendar |
| Principal | Attendance (as admin) | Not marked yet (red): "N classes" and which; See who | Exams (violet) | Staff away (orange) | Coming up (blue) |
| Teacher | Up next: class, subject, room, time; Take attendance (when they are the class teacher and it is not taken) | Marks to enter (violet): "entered of total", class, exam; Enter marks | Your day (blue): classes today, next free period; See timetable | Your students (orange): back after an absence; See who | — |
| Accountant | Take a payment: payments today; Find a student | Collected today (gold): total, cash and bank split; See payments | Overdue (red): amount, accounts; See accounts | Due this week (blue): amount, invoices; See invoices | — |

Denominators: "classes" means the classes expected to take attendance today under the school's attendance policy. A once-a-day school counts grade sections, not subject classrooms (T-1). The button repeats the remainder exactly (T-3). A card whose data is missing or zero is left out rather than shown empty, and the row keeps its order. The brand card is never left out: on a quiet day it says so.

### 6.2 Academics (P5)

Boards: A1 to A3 for admin and principal, A5 and A6 for teacher.

- **Overview** (`/academics`):
  - large title "Academics";
  - a 2 × 2 grid of tiles: Students (count, joined this term), Classes (count, "N not marked today" in warning ink), Exams ("N results ready to publish" in info ink), Curriculum (courses, "N to check"). Each tile opens its place;
  - "Attendance by grade": one 46 px row per grade with a bar (teal; gold under 88 %) and the percentage, or "Not taken" in warning ink when the grade has no marks yet (A-1);
  - a tertiary row: "School year, periods, grades and rooms are set up in Settings", which opens the account sheet.

  No greeting, no flat slab, no month strip on the phone (A-2, A-3, SH-3).
- **Classes, admin:** sections "Not marked yet" (first), then "Marked today · N classes". Rows are grade sections ("7 B", "Class teacher … · N students") with a pill: "Not taken" (warning) or "N present" (success). Tap a row to push the classroom (C-2).
- **Exams:** sections by stage ("Ready to publish", "Entering marks", "Published"), one status per row (E-2).
- **Teacher, Classes:** "Today" (their periods in time order, each with what it still needs: "Taken", "Not taken", "16 marks left"), then "Rest of the week".
- **Teacher, Students:** sections per class they teach, with their class-teacher section first. Pills: "Absent today", "Back today".
- **The title chevron section sheet is removed** on phones (SH-4). The dock is the module's navigation.

### 6.3 Pushed screen: the classroom (P6)

Board: D7. Route `/academics/classrooms/$id` with no `mode`.
- **Bar:** "‹ Classes".
- **Header:** the secondary line ("Grade 7 · you teach Science"), the title "Class 7 B", and an avatar stack (32 px faces overlapping by 4, so the initials are never clipped (A-5), with "+N") next to "N students".
- **Grouped rows:** Today (Attendance, Science period, Topic), Class (Students, Class teacher, Timetable) and Progress (Term marks, Attendance this month, Absent 3+ days).
- **Dock:** back, "Take attendance" (only when the viewer may take it and it is not taken), and a secondary "Enter marks" circle. Each opens its existing task screen, where the dock hides.

### 6.4 Finance (P7) and People (P8)

Boards: F1 to F3, E1 and E2.

- **Finance overview** (`/finance`):
  - a search field "Find a student to take a payment" (it opens the payment search: F-1);
  - two stat cards side by side: "Not due yet" and "Overdue" in danger ink (F-2: separate figures);
  - Needs you;
  - "Collected today · amount" with the latest payments;
  - a tertiary row "Fee structures and discount rules are set up in Settings".
- **Payments, Invoices, Accounts:** the list data view (§6.5). Accounts shows the overdue amount in danger ink.
- **An accountant** gets Payments and Accounts as Level 1 tabs (F3). Their Today replaces the Finance overview.
- **People overview** (`/people`):
  - two stat cards: "In today" ("21 of 24") and "Away" (warning ink);
  - Needs you, with "N staff can't sign in: invite them" first, because it blocks attendance and marks (PE-1);
  - "Away today";
  - a tertiary row "Users, access and roles are set up in Settings".

  No "Coming soon" card (X-5).
- **Staff, Leave, Attendance:** the list data view. In Staff, "Can't sign in yet" comes first, with an Invite or Remind pill.

### 6.5 One data view for every list (P4)

Boards: L1 to L4, plus every list board. Applies to Students, Classes, Exams, Payments, Invoices, Accounts, Staff, Leave and Staff attendance, for every role. Later lists adopt it too. No list keeps its own variant.

- **Toolbar:** a search field (flex 1, 44 high, placeholder "Search {list name}") and a filter button beside it (44 × 44, sliders icon, `aria-haspopup="dialog"`).
  - With filters on, the button turns `--tint-soft` / `--tint-ink` and shows a count badge in `--tint`.
  - Below the toolbar, applied filters show as removable chips, each with an "×" and the label "Remove filter {name}".
- **Sticky:** the toolbar and its chips stick under the compact bar while scrolling in both directions (L4). When stuck, they get the glass, 6 px above and 8 px below, and the hairline.
- **Filter sheet:** a bottom sheet, max 80 % high, radius 28, with a grabber.
  - Header: "Reset", "Filters", "Done".
  - Groups: a label, then wrapping chips. Each chip is 44 high, radius 22, padding 0 16, 15 / 500. Selected: `--tint-soft`, `--tint-ink`, an inset 1.5 px `--tint` ring and a check. Unselected: `--background-secondary` with a 0.5 px hairline ring.
  - Footer: "Show N results" (52 high, radius 26, `--tint`). N counts live as chips change.
  - Within a group the options are OR; across groups they are AND.
- **Empty state:** "No {list name} match these filters" (17 / 600) and a "Clear filters" button (L3). It never goes blank.
- **Filter groups in round 1:**

  | List | Groups |
  | --- | --- |
  | Students (admin) | Class (each section) · Status (Absent today, Fee overdue) |
  | Students (teacher) | Class (their classes) · Status (Absent today, Back today) |
  | Classes (admin) | Attendance (Not taken, Taken) · Grade |
  | Classes (teacher) | When (Today, Rest of the week) · Needs (Attendance not taken, Marks left) |
  | Exams | Stage (Ready to publish, Entering marks, Published) · Grade |
  | Payments | Method (Cash, Bank, Cheque) · Day |
  | Invoices | Status (Issued, Draft, Overdue) · Month |
  | Accounts | Overdue (More than 30 days, Under 30 days) · Grade |
  | Staff | Sign-in (Can't sign in yet, Signed in) · Role (Teachers, Office) |
  | Leave | When (Away today, Coming up) · Type (Sick, Casual, Personal, Maternity) |
  | Staff attendance | Status (In, Not in, On leave) |

- **Desktop, later:** the same idea becomes a sticky table toolbar and header. It is not in this epic.

### 6.6 Account sheet (P2)

Board: A4. Replaces the content of `apps/shell/src/components/layout/PhoneAccountSheet.tsx`. Opened by the account circle and by the "set up in Settings" rows.

1. **Header:** a 52 px avatar, "Your account" (20 / 700), the role, and "Done".
2. **School row:** the school's name and "N schools in your organization". "Switch" appears only when there is more than one school.
3. **Setup grouped by module, with crayon chips.** Only the groups the person may open appear:
   - School setup (violet): School year and terms, Periods and bells, Grades and classes, Rooms and departments.
   - Finance setup (gold): Fee structures, Discount rules.
   - People setup (orange): Users and access, Roles.
   - A teacher sees "You": Profile, Sign-in and security, Notifications. An accountant sees Finance setup and "You".
4. **Appearance and language:** Appearance (Light, Dark, Automatic, as today's sheet offers) and Language (an EN / ने segmented control).
5. **Sign out:** in danger ink, alone in its group.

Setup pages open as pushed screens with "‹ Account". They no longer switch the sidebar module (Y-5).

### 6.7 Calendar

The Today "Coming up" card and the Academics overview open `/calendar` as a pushed screen (back returns where you came from: CA-6). Whether Calendar also gets a dock place is decision D5.

### 6.8 Landscape, tablet, desktop

Unchanged in this epic. Phone landscape keeps its inline bar. Glass tokens and the list data view primitives must not change desktop rendering.

### 6.9 Student and parent portals (P10: design only)

Boards: X1 and X2 are a fresh concept. The current portals are thrown away, not ported. **Do not implement from these boards.** P10 is a second design round with the owner.

The concept, for reference:
- the same dock rules;
- the parent sees one card per child, and everything below follows the selected child, with fees as a first-class tab;
- the student's home is "now" and "later today", with results and attendance as tabs;
- Fraunces display type separates the portals from staff screens.

## 7. What already exists to build on

Reuse these; extend them, and do not fork them.

| Need | Existing | Change |
| --- | --- | --- |
| Persona and tabs | `apps/shell/src/lib/phone-persona.ts` (`phonePersona`, `TABS`, `isTaskScreen`), `lib/tab-bar.ts` | Add `deriveDock`. Admin and principal tabs already match Level 1. |
| Dock | `apps/shell/src/components/layout/TabBar.tsx` (portrait `bar`) | Rebuild as the glass dock. Keep `inline` for landscape. Keep press-to-preload. |
| Page frame | `packages/ui/src/components/hig/MobilePageFrame.tsx` (30 px title, sticky accessory, phone-chrome slot) | 28 / 34 title; glass compact bar; publish the primary action for the pushed dock. |
| Today | `apps/shell/src/components/home/phone/{PhoneToday,SchoolToday,TeacherToday,AccountantToday,parts,hooks}.tsx`, `lib/today-moments.ts`, `hooks/useHomeData.ts`, `components/layout/TodayHeader.tsx` | Card row per role; remove the date line and switcher. |
| Today card | `packages/ui/src/components/hig/TodayCard.tsx` (area tones), `AvatarStack.tsx` | Add the brand variant and the fixed 280 × 212 geometry; reduce the avatar overlap to 4 px. |
| Search, filters, chips | `hig/SearchBar.tsx`, `hig/ChoiceSheets.tsx` (`FilterSheet` with `resultCount`), `page-kit/FilterChips.tsx`, `page-kit/SearchPill.tsx` | Compose one `ListToolbar` (search, filter button, chips, sticky) and match the sheet anatomy in §6.5. |
| Grouped rows, tiles | `hig/GroupedList.tsx`, `hig/MobileCardRow.tsx`, `hig/AreaTile.tsx` | Match §3.3. |
| Account sheet | `apps/shell/src/components/layout/PhoneAccountSheet.tsx`, `config/sidebar-modules.ts` (the settings and setup groups) | Regroup as in §6.6. |
| Needs you data | `apps/finance/src/components/overview/needs-you.ts`, `apps/people/src/lib/people/overview.ts`, `apps/shell/src/lib/today-moments.ts` | Expose the counts for badges without loading module remotes (§11). |
| Crayon tokens | `packages/theme/src/base.css` `--crayon-*` | Add `--badge-bg`, `--material-glass`, `--material-glass-edge`, `--shadow-float` and `--brand-gradient`, and add the pairs to `contrast.test.ts`. |

## 8. Phases

One sub-issue of #756 per phase; each issue is the full brief for its phase. P0 comes first. P1 and P2 can run in parallel after it. P3 to P8 need P0 and P1; P5, P7 and P8 also need P4. P9 runs last over everything; P10 is design work and can start any time.

| Phase | What | Needs | Done when |
| --- | --- | --- | --- |
| **P0** (#758) | Foundations: tokens (§3.1), the lean page frame and compact bar (§5), `ListToolbar` and the filter sheet anatomy, the Today card variant, avatar overlap | — | Primitives match §3 and have unit tests; contrast pairs pass in both themes; no desktop change |
| **P1** (#759) | The dock: `deriveDock` with a test per row of §4.2; glass capsule, levels, badges, account circle, module switcher, scroll condense, press and hold, reduced motion | P0 | D1 to D6 and D8 match; the dock unit tests cover every persona × route row |
| **P2** (#760) | Account sheet and Settings regrouping | P0 | A4 matches; setup pages open from it; "Switch" only with more than one school |
| **P3** (#761) | Today per role | P0, P1 | T1 to T5 match; T-1, T-3, T-4 and T-7 are closed |
| **P4** (#762) | One data view on all nine lists | P0, P1 | L1 to L4 match; every list in §6.5 has its groups; the empty state works |
| **P5** (#763) | Academics: overview, lists per role, the section sheet removed | P1, P4 | A1 to A3, A5 and A6 match; A-1, C-2, E-2, SH-3, SH-4 and CU-1 are closed |
| **P6** (#764) | Pushed screen pattern on the classroom | P1 | D7 matches; no blank frame (SH-5); toasts clear the bar (SH-6) |
| **P7** (#765) | Finance | P1, P4 | F1 to F3 and D5 match; F-2 is closed |
| **P8** (#766) | People | P1, P4 | E1 and E2 match; PE-1 leads Needs you; no "Coming soon" |
| **P9** (#767) | Parity, dark mode, accessibility, Nepali | P1 to P8 | Every board compared in light and dark (§10); VoiceOver pass; 44 pt; reduced motion and transparency; `ne` strings fit |
| **P10** (#768) | Student and parent portals: design round 2 | — | The owner approves new boards; then build issues are filed |

## 9. Decisions for the owner

The defaults are what the boards show. Change them only on the owner's word.

| | Decision | Default in the boards |
| --- | --- | --- |
| D1 | Crayon colours on Today cards and row icon chips. HIG §10.4 allowed brand gradients on one Today card only and no per-area hues; the design system gives each area a crayon. | Crayons on Today cards and icon chips only; never on the dock, titles or buttons. The approved boards use them. |
| D2 | Idle mid-list: does the condensed dock come back by itself? | It stays condensed until you scroll up, reach the top or tap. |
| D3 | The Academics dock holds four places. | Overview, Students, Classes, Exams; Curriculum is an Overview tile. |
| D4 | The accountant gets Finance pages as Level 1 tabs instead of a module level. | Yes: Today, Payments, Accounts. |
| D5 | Calendar's place: a dock place, or reached from Today and the overview only. | No dock place; opened from Today's "Coming up" card and the overview. |
| D6 | `/people/attendance` is a task screen today (dock hidden) but a People place in the boards. | The day list is a place; marking a person in or out opens the task screen. |
| D7 | Surface tint: the boards' page background is the design system's `#f3faef` (light mint); production is `#F2F4F3` (neutral). | Production tokens. Parity tolerates this one surface difference unless the owner adopts the design-system values. |

**White text at 4.5:1.** Where a board colour puts white text below 4.5:1, production uses the closest shade that reaches it, as the owner ruled for the badge on #758:

| Where | Board | Production | White on it |
| --- | --- | --- | --- |
| Dark badge | `#d0605a` (3.82:1) | `#ca4d46` | 4.50:1 |
| Lead card gradient's end stop | `#3f8e94` (3.81:1) | `#398187` | 4.50:1 |

The lead card's caption is white, like its figure; the boards' 88 % white measured about 4.0:1 under the end of the caption.

## 10. Visual parity check

Each phase PR, before review:
1. Screenshot every board the phase owns at 375 × 812 (@2x), in light and in dark, on the internal-dev tenant (never a pilot tenant).
2. Put each screenshot next to its PNG from `mobile-prototypes/phone-shell/screens/` in the PR description.
3. Check: layout and order, sizes and radii (§3.3), type (§3.2), colour roles (§3.1), dock state, and copy. Data values will differ, and the surface tint may differ (D7). Anything else is a bug.
4. Run the CI checks on the PR. This workstation does not run e2e or a full dev stack (CLAUDE.md); a single shell dev server for the screenshots is the limit.

## 11. Data and request budget

- **Badges and Today reuse what Today already loads** (`useHomeData`: attendance overview and the finance summary). People's sign-in count needs one small read: add it to the existing bootstrap wave or the Today wave, never a third wave (spike N-1: two chained waves already take 3.3 s on fast Wi-Fi).
- **Badges must not load a module remote.** The shell owns the counts.
- **"Not taken" versus 0 %** (A-1) needs per-grade "has any marks today" from the attendance overview. If the API does not give it, file a backend issue on `shoaibrain/edforge`, mark the phase `blocked:backend`, and show "Not taken" only where it can be known.
- **"Classes expected today" under a once-a-day policy** (T-1) depends on the school's attendance policy. Same rule: if the API cannot answer, file it and mark the phase blocked.
- **Filters** run on the server where a list already searches on the server (`useServerSearch`), and otherwise on the loaded page. The count in "Show N results" is the same count the list will show.
