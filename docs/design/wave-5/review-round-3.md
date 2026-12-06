# Wave 5 design, round 3: independent review and disposition

Two independent reviewers went through all seven prototypes (boards, `index.html`, READMEs) before the owner's final look.

- **UX review:** a UX designer read the boards from the user's side: one meaning per word, one number per fact, grammar, states and accessibility.
- **Platform review:** a platform and UI engineer checked the boards against the live code: the shell, routes, page-kit, data sources, what could be deleted, and how to slice the work.

This page records every finding and what round 3 did with it. **Accepted** means the boards and READMEs changed. **Declined** means the finding was not taken, with the reason. **Deferred** means it is recorded for the slicing phase or for a backend issue.

## Decisions that changed the design

| # | Finding | Outcome |
| --- | --- | --- |
| 1 | **Tablet chrome was a new shell.** The boards gave the tablet the phone's dock, but the app gives it a 68 px icon rail and top bar (`useShellLayout`, `AppShell`). (platform, blocker) | **Accepted.** Tablet 768–1023 now has the top bar with a compact switcher plus the 68 px icon rail, side panels, and secondary actions behind More. Landscape 1180 gets the desktop shell, as today. The dock is phone only. The P-4 landscape question is closed. |
| 2 | **Persona sidebars differ from the code.** The code picks the sidebar module from the path; the boards give each role its own places. (platform, blocker) | **Accepted as a deliberate change**, documented in the wave README: a persona × place table with the lit item and badges for each. The principal loses Finance. Home is renamed Today. Implementing it needs `detectModuleFromPath` plus the persona, and `Breadcrumbs` relabelled. |
| 3 | **Figures with no data source.** Examples: “2 cheques to deposit”, “overdue more than 30 days”, staff away. (platform, blocker) | **Accepted.** Cheques were removed; the accountant's Needs you now lists only flags the live pages already compute (late, paid twice, never paid). “Over 30 days” was removed everywhere. Each prototype README has a Data sources table (exists / derivable / backend needed, and what shows if missing). |
| 4 | **“Server paging” and a 50-row pager don't match the code**, which loads every page and filters on the device. (platform, blocker) | **Accepted.** The device-side load stays; server paging is listed as a backend dependency. Every list defaults to 25 rows. |
| 5 | **“The existing page, kept” was inaccurate** for Students, Staff and Accounts. (platform, major) | **Accepted.** These now use the live columns, chips and bands:<br>• Students: Student, Classrooms, Guardian, Family, Attendance, Status.<br>• Staff: Working today, Logins, To do; Role and Login pills; Show chips; Person, Today, Classrooms, Set up, Login.<br>• Student accounts: Owed now ages, Most late, To do; Owes · Late · Previous dues · On an agreement · Nothing owed · All; Child, Owed, How late, Previous dues, Paid this year, Last payment. |
| 6 | **What a row does was unclear:** link, Quick look or selection. (platform + UX, major) | **Accepted, corrected after owner comment.** A row opens Quick look in the page, as the live pages do (`?sel=`): a card beside the table at 1280 and up, with the table narrowed to its key columns; a card in the page flow below 1280. Round 3 first drew it as a full-height panel over the page; that was wrong and is redrawn. A checkbox selects, and the selection bar holds the bulk actions. New screens: P-2 6, 7 and 13. |
| 7 | **URL keys across 768 px:** the phone uses `filters=`, desktop uses discrete keys. (platform, major) | **Accepted.** The live keys for each list are listed in the wave README. The phone sheet keeps writing `filters`, and the discrete keys are kept when crossing 768 px. Unifying them is a slicing task. |
| 8 | **Figures disagreed across boards:** 46 named three ways, departments 3 vs 6, the teacher's day, 62 vs 47 school days, bell sets 2 vs 3, Anisha's amounts, receipt still-owed, month strip. (UX + platform) | **Accepted.** All are reconciled, and `node _build/checks.mjs` now asserts the sums before publishing. |
| 9 | **P-1 done state contradicted itself:** “94% present” beside “26 classes haven't taken attendance”. (UX, blocker) | **Accepted.** In the done state the row and the Academics badge both disappear. |
| 10 | **P-8 Open 2084 was live mid-year** and irreversible. (UX, blocker) | **Accepted.** It is turned off until 1 Baishakh (“Opens from 1 Baishakh 2084”). The dialog is drawn as on 1 Baishakh, with typed confirmation. |
| 11 | **Money words were inconsistent** (overdue / over 30 / late; what Owed includes). (UX, major) | **Accepted.** Owed = this year's open invoices = not due + late. Late = past due by any number of days, with ages 1–30 / 31–60 / 60+. Previous dues are always shown apart. See the glossary. |
| 12 | **Naming drift:** Classes/Classrooms, Accounts/Student accounts, Take payment, Users and access, Not taken/Not marked, BS spellings. (UX + platform) | **Accepted.** One name each, listed in the glossary. Classrooms is used for every role, and “Accounts” is only the phone dock's short label. Both are flagged as changes from round 1. |
| 13 | **Back and pushed-screen grammar** varied by width. (UX, major) | **Accepted.** On wide screens the breadcrumb replaces in-page back, and pushed actions move to the header on tablet as well as desktop. Phone pushed screens keep back plus the action in the dock. |
| 14 | **Role dead ends:** the principal's Finance card, teacher links, Calendar. (UX, major) | **Accepted in part.** The principal's fees card is read-only. The teacher's “See timetable” and Classrooms rows link. A Calendar route on the phone is **deferred** (it maps to Today in `phone-dock.ts`; it needs its own decision). |
| 15 | **The receipt was not fit to send.** (UX, major) | **Accepted.** It now has the absolute BS and AD date, the school name and PAN, the child, payer, method and receiver, the invoices paid, what is still owed (NPR 26,500, not due), and Void or refund. |
| 16 | **P-5 roll call and marks left out existing rules.** (UX + platform) | **Accepted.** Added absence reasons, the lock time, the next class, and the bar copy “Saving marks the class as taken”. Marks get AB/EX, save is blocked by an invalid mark with “Go to the mark to fix”, and the average is computed from the totals. One mark sheet component. |
| 17 | **P-8 editors:** holiday title, bulk add inside the editor, lock copy, Delete on phone sheets, wrong AD hint. (UX, major) | **Accepted.** The editor is titled “Edit Dashain break”, and “Add Nepal's public holidays” moved to the list header. The lock copy is precise. Phone sheets have Delete. 2 Kartik 2084 = Tue 19 Oct. |
| 18 | **P-6:** the switcher became a link; badges on `/schools`; more than 10 schools. (platform + UX) | **Accepted.** The switcher is a menu (search, All schools, the schools), and module badges are hidden on `/schools`. Only one urgent tone, and sparklines are labelled. The 10+ schools gap is recorded as an open question. The live `/schools` redirect stays until P-6 ships. |
| 19 | **Phone landscape and 1024 portrait were unaddressed.** (platform, major) | **Accepted.** The breakpoints table covers them: landscape keeps the inline top-bar tabs; 1024 portrait is a tablet. Retiring the landscape-only views is **deferred** to slicing (Q8). |
| 20 | **P-8 baseline was misstated** as 5.1k LOC. (platform) | **Accepted.** The real baseline is 2,823 LOC (3,690 with tests). P-8 extends the existing `/academics/setup/*` pages. |
| 21 | **Desktop lists showed 2–4 rows** at 1280×800. (UX, major) | **Accepted in part.** The desktop band is compact, group rows are dropped under 25 rows, and the duplicate key text is gone. The band, pills and presets stay: the owner asked to keep the existing grammar. |
| 22 | **Filter state was ambiguous:** All stayed lit under a flag; phone and desktop filters differed. (UX, major) | **Accepted.** All is not lit while a flag filters, and the phone sheet offers the same filters as the pills and flags. |
| 23 | **The phone row's trailing slot meant two things** (fee or attendance). (UX, major) | **Accepted.** Fees left the Students list: they need the finance permission. The trailing pill is today's attendance. |
| 24 | **The principal's Today repeated “26”.** (UX, minor) | **Accepted.** The cards are Attendance, Fees today (read-only), Exams, Staff away and Coming up. |
| 25 | **The Students summary line implied a final count.** (UX, minor) | **Accepted.** It now reads “14 absent so far · 212 of 598 marked”. |
| 26 | **The teacher's week showed Mon–Wed only**, and the day missed 8 A. (UX, minor) | **Accepted.** The week is Mon–Fri with Friday's short day, and the day follows the Upper bells. |
| 27 | **Sort affordance and “column filters”.** (UX, minor) | **Accepted.** The sorted column shows an arrow and `aria-sort`, matching the Sort pill. |
| 28 | **The avatar popover clipped Sign out** at 800 px. (platform, polish) | **Accepted.** The popover scrolls inside its max height, and Sign out stays reachable. |

## Declined, with the reason

| Finding | Why not |
| --- | --- |
| Replace the persona sidebar with the path-based one (option in #2) | The owner wants role-shaped navigation. It is kept, documented, and costed in slicing. |
| Drop the band, pills or presets on desktop to fit more rows (#21) | The owner explicitly asked to keep the existing list grammar on big screens. |
| Draw the undrawn lists (Invoices, Exams, Leave, Users & access, Families, Guardians, Enrollments) | They follow the same template. Each slice's issue will name its columns, chips and URL keys from the live page, as the boards now do for Students, Staff and Accounts. |
| Pixel acceptance against the boards | The boards are kit renderings, not page-kit. Acceptance is written as behaviours, figures and URL keys, with the fold measured in the real app. |

## Deferred to the slicing phase (after owner sign-off)

These were not designed in round 3. Each needs a decision or a slice of its own.

- **States not drawn:** loading or skeleton, network and save failure, the offline-queued roll call, first run (`GettingStartedGuide`), no open year, holiday or no-school days, an empty Needs you, permission denied per role, long names, and the `ne` locale with Devanagari digits.
- **Money format rule:** short (1.85 crore) or full (NPR 18,42,500), and the rounding rule so parts add up. The boards use short in bands and cards, and full in rows and receipts.
- **The view switch means two things:** grouping on some pages, layout on Staff. Each page needs its own URL key.
- **Column visibility by container width** rather than device.
- **Table rows are links with a checkbox inside.** Build them as `DataTable` rows with a row action, not a link wrapper.
- **The `/finance/configuration/payment-gateways` orphan:** delete it, or list it under Finance setup.
- **“Also in Finance” rows** keep their permission gates (Agreements: `manage:billing`).
- **Backend:**
  - **Needed:** server paging and per-preset counts; server-side ageing of what is owed (already pending); an organization schools summary for more than 10 schools; a single year-readiness flag; grade-scoped closures; a scheduled year open.
  - **Nice to have:** count reads, so that Today does not load whole lists for staff away, leave and accounts late; one upcoming-events read for Coming up. Each of these can be derived today: see each prototype README's Data sources table.

## For the slicing phase: the engineer's deletion list (to verify when slicing)

**High confidence, once the prototypes are approved:**

- **Desktop home (P-1):** `apps/shell/src/components/home/AdminCommandCenter.tsx`, `TeacherDashboard.tsx`, `AttendanceTrendCard.tsx`, `AttendanceTrendFooter.tsx`, `FinanceSummaryCard.tsx`, `MySectionsCard.tsx`, `RecentActivityFeed.tsx` (about 1.6k LOC). Prune `hooks/useHomeData.ts` and `home.store` `isHomeV2Active`.
- **Old planner (P-8):** `apps/shell/src/pages/settings/school/year/**` (3,690 LOC with tests), `academics-setup/year/legacy-redirect.tsx`, the `allowLegacyPlanner` / `isLegacyPlannerAllowed` escape hatches, and the Settings “Calendar & terms” nav item.
- **Sidebar nav entries (routes stay):** Academics Curriculum and Calendar; Finance Agreements and Credit Notes. These become links from the overviews.

**Medium confidence:**

- **Landscape-only views (Q8):** `SchoolToday`, `TeacherToday`, `AccountantToday`; the academics and finance `PhoneOverview`; `ArrangeAcademics`, `YearMonths`, `PhonePeople`.
- **Desktop overviews replaced by one tree (P-3):** academics `OverviewToday` and `overview-v2/*`; finance `OverviewBand`, `OverviewCards`, `OverviewSide`; the desktop branch of the people overview.
- **The `/schools` desktop redirect (P-6),** once P-6 ships.
- **The account sheet's module-setup groups** (`ACCOUNT_SHEET_SOURCES` / `ACCOUNT_SHEET_GROUPS`).
- **Bespoke chips and toolbars** (finance `chip-styles.ts`, the Students toolbar), once page-kit is extended.
- **One of the two marks-entry paths** (`RecordMarksStep` or the exam `MarksTab`).

The tablet rail is **not** deleted: round 3 keeps it (#1).

## For the slicing phase: the engineer's slice proposal (to refine with the owner)

0. **Backend issues first,** from the Deferred list above.
1. **Settings dedupe** and repointing inbound links.
2. **P-8 planner writes** on `/academics/setup/*`, then delete the old planner. This is the S4 critical path (2027-03-15).
3. **Shell:**
   - persona-aware sidebar and rail, the Today item, badges from Needs you counts, Home renamed Today;
   - the avatar menu and account groups.
4. **P-1 Today on tablet and desktop** as a widened `PortraitToday`. Delete the old desktop home.
5. **List contract:** page-kit extensions, URL keys, Quick look and selection. Then pages in order: Payments (pilot), Accounts, Invoices, Students, Classrooms, Staff, Curriculum. Delete the bespoke toolbars.
6. **P-3 overviews,** one tree per module. Delete the old overviews and retire landscape (Q8).
7. **P-5 roll call and marks on wide screens,** with one marks path.
8. **P-6 `/schools`.** Delete the redirect.

Each slice's issue carries its board PNGs, the README's figure and data-source table, the URL keys, and behaviour-level acceptance criteria.
