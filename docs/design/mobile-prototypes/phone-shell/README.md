# EdForge phone experience: prototype round 1 boards

The screens behind [`../../edforge-phone-experience.md`](../../edforge-phone-experience.md) and epic #756. The owner reviewed and approved them on the design canvas on 4 Dec 2026.

- **Interactive canvas:** *EdForge phone — dock, Today, modules (prototype round 1)*. It is private, and the owner shares the link.
  - The top frame is the clickable prototype: a role switch (organization admin, principal, teacher, accountant), light and dark, live scroll behaviour, press-and-hold labels, the module switcher, the account sheet, and working filters on every list.
  - Every other phone is that same component frozen in one state. So a board can never disagree with the prototype.
- **`screens/`:** PNG renders of every board at 2×. Phones are 375 × 812 (1500 × 1624 px), and the prototype frame is 820 × 860.
  - They were rendered locally from `src/` with headless Chromium and a small template shim, not with the canvas viewer.
  - Glass, blur, fonts and layout match the canvas.
- **`src/`:** the board sources (`.dc.html`) and `canvas.json`.
  - `Main.dc.html` holds every screen. Its script is the clearest statement of the design's data and rules: the persona tabs, the module dock places, the badge counts, the Today card sets, the list filters and the scroll thresholds.
  - The other phone files only set props on `Main`.
  - The files need the canvas runtime to be interactive; otherwise read them as annotated markup.

**Content:**
- **Data:** every person, class, amount and school is made up. "Hillside Academy" is not a tenant.
- **Dates:** Bikram Sambat, with today as 18 Mangsir 2083 (4 Dec 2026).
- **Colour:** the prototype uses the EdForge design-system values ("Daylight" and "Dusk"). Build with the production tokens named in the spec's token map (§3.1), not with hex.

## Boards

`P` is the phase in the spec's §8 and the matching sub-issue of #756. Issues: P0 #758, P1 #759, P2 #760, P3 #761, P4 #762, P5 #763, P6 #764, P7 #765, P8 #766, P9 #767, P10 #768.

| ID | Board | Who | Route | PNG | P |
| --- | --- | --- | --- | --- | --- |
| — | Clickable prototype with the role and theme switch and the change notes | all | all | `Main.png` | all |
| D1 | Dock at rest: four places, active label, badges, account circle | admin | `/home` | `DockRest.png` | P1 |
| D2 | Scrolling down: the dock condenses to the current tab; a dot says others need you | admin | `/home` | `DockScrollDown.png` | P1 |
| D3 | Scrolling up: the dock returns, compact title bar stays | admin | `/home` | `DockScrollUp.png` | P1 |
| D4 | Press and hold a tab: its name appears | admin | `/home` | `DockLongPress.png` | P1 |
| D5 | Inside Finance: back plus the module's four places | admin | `/finance` | `DockModule.png` | P1, P7 |
| D6 | Hold the back button: jump to another module | admin | `/academics` | `DockSwitcher.png` | P1 |
| D7 | Pushed screen: back, the screen's one action, one secondary | teacher | `/academics/classrooms/$id` | `DockPushed.png` | P6 |
| D8 | Dark, condensed, list scrolled | admin | `/academics/students` | `DockDark.png` | P1, P4, P9 |
| T1 | Today: attendance, fees, staff sign-ins, exams, coming up | admin | `/home` | `TodayAdmin.png` | P3 |
| T2 | Today: attendance, not marked yet, exams, staff away, coming up | principal | `/home` | `TodayPrincipal.png` | P3 |
| T3 | Today: up next, marks to enter, your day, your students; timeline below | teacher | `/home` | `TodayTeacher.png` | P3 |
| T4 | Today: take a payment, collected, overdue, due this week; just now below | accountant | `/home` | `TodayAccountant.png` | P3 |
| T5 | Today in dark | teacher | `/home` | `TodayTeacherDark.png` | P3, P9 |
| A1 | Academics overview: four tiles, attendance by grade, setup hint | admin | `/academics` | `AcadAdmin.png` | P5 |
| A2 | Classes: not marked first, then marked | admin | `/academics/classrooms` | `AcadAdminClasses.png` | P5 |
| A3 | Exams grouped by stage | admin | `/academics/exams` | `AcadAdminExams.png` | P5 |
| A4 | Account sheet with setup grouped by module | admin | sheet over `/academics` | `AcadSettings.png` | P2 |
| A5 | Classes, today first | teacher | `/academics/classrooms` | `AcadTeacher.png` | P5 |
| A6 | Students by class | teacher | `/academics/students` | `AcadTeacherStudents.png` | P5 |
| F1 | Finance overview: search to pay, not due and overdue, needs you, collected today | admin | `/finance` | `FinanceAdmin.png` | P7 |
| F2 | Payments | admin | `/finance/payments` | `FinancePayments.png` | P7 |
| F3 | Accounts as an accountant's top-level tab | accountant | `/finance/accounts` | `FinanceAccountant.png` | P7 |
| E1 | People overview: in today, away, needs you, away today | admin | `/people` | `PeopleAdmin.png` | P8 |
| E2 | Staff: can't sign in first | admin | `/people/staff` | `PeopleStaff.png` | P8 |
| L1 | Filter sheet open | admin | `/academics/students` | `ListFilterSheet.png` | P4 |
| L2 | A filter applied: chip under the search, count on the button | admin | `/finance/accounts` | `ListFiltered.png` | P4 |
| L3 | Nothing matches: say so, offer Clear filters | teacher | `/academics/classrooms` | `ListEmpty.png` | P4 |
| L4 | Scrolled: search and filter bar pinned under the compact title | admin | `/academics/students` | `ListScrolled.png` | P4 |
| X1 | Parent: one card per child, everything follows the child | parent | concept | `Parent.png` | P10 |
| X2 | Student: now, later today, coming up | student | concept | `Student.png` | P10 |
