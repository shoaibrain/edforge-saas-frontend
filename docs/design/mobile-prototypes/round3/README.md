# EdForge mobile prototypes: round 3

The phone screens behind [§11 of the HIG system](../../edforge-apple-hig-system.md#11-revision-3-field-audit-after-pr-a-pr-s-m1-and-m2) and the [fix and polish backlog](../../hig-audit/fix-and-polish-backlog.md).

- **Interactive canvas:** *EdForge Mobile — Round 3 screens* (private; the owner shares the link). Tabs, rows and back buttons link between artboards. The Today artboard has two tweaks: **moment** (attendance open, attendance done, marks due, quiet day) and **schoolName** (short name, long name, long name with a short name set).
- **`screens/`:** PNG renders at 2×, 390 × 844, light. Today shows its default moment (attendance open).
- **`src/`:** the artboard sources (`.dc.html`) and `canvas.json`. They need the canvas runtime to be interactive; read them as annotated markup.
- **Building them:** follow the [implementation plan](../../hig-implementation-plan.md). It maps every screen to the code that renders it today, splits the work into two lanes and lists what each PR builds and deletes.

Colour follows the round 3.4 revision (§11.19): teal for actions only, Academics violet, Finance blue and People plum for area tiles and each area's own data, one severity rule, neutral faces and info. Before 3.4, everything was built from the §1.5 tokens:

- one tint `#2B6F7A`;
- neutral surfaces `#F2F4F3`, `#FFFFFF` and `#EAEDEC`;
- red, amber and green only for status;
- initials on neutral tones (P9);
- Inter.

Every name, school and number is made up. These are design references, not production code: build the real screens from the `packages/ui` HIG primitives (`MobilePageFrame`, `GroupedList`/`ListRow`, `MobileCardList`/`MobileCardRow`, `SearchBar`, `FilterSheet`, `PickerSheet`, `Sheet`, `ConfirmSheet`, `TodayCard`, `AvatarStack`, `StatusChoice`, `StickySaveBar`).

## Screens

| ID | Screen | Route it renders at | PNG | Spec | Backlog |
| --- | --- | --- | --- | --- | --- |
| T1 | Principal Today: header with the school as title, ranked "Now" card, Also now, this year's tiles. Long-name variants: no short name (3 balanced lines at 20px) and short name set | `/home` | `screens/Main.png`, `-LongName`, `-ShortName`, `-AttendanceDone`, `-MarksDue` | §11.4, §11.5, §11.6, §11.8 | TD-01, TD-02, TD-03, TD-05 |
| T2 | Admin Schools hub (2+ schools) | new `/schools` (shell) | `screens/SchoolsHub.png` | §11.7 | TD-04 |
| T2b | Admin with one school: Your school (last year, schools like yours, set-up, family reach, add a branch) | opened from the Today title | `screens/OneSchool.png` | §11.16 | TD-09, IN-01b |
| T3 | Academics overview that follows the school year: strip, phase card, also this time of year | `/academics` | `screens/AcademicsOverview.png` (teaching), `-NewSession`, `-Exams`, `-YearEnd` | §11.7, §11.8, §11.16 | AC-01, TD-08 |
| T3b | Arrange Academics: follow the school year, pinned, shown, hidden | Edit on T3 | `screens/AcademicsEdit.png` | §11.16 | TD-08 |
| S1 | Settings › Organization | `/settings/organization` | `screens/Organization.png` | §11.2 | SH-02, SH-09 |
| S2 | Students with a Records group: Families and Enrollments (no tab strip) | `/academics/students` | `screens/StudentsRoot.png` | §11.12 | AC-07 |
| S3 | Families (with reach filters; guardians live inside a family) | `/academics/students?tab=families` | `screens/Families.png` | §11.12 | AC-07 |
| S4 | One family: children, guardians, fee agreement, balance (file name kept as `Guardians` so comment threads stay anchored) | `/academics/students?tab=families` → a family | `screens/Guardians.png` | §11.12, R3-7 | AC-07, BE-01 |
| S5 | Enrollments: waiting, with the admit sheet open | `/academics/students?tab=enrollments` | `screens/Enrollments.png` | §11.12 | AC-07 |
| M1 | Finance overview | `/finance` | `screens/FinanceOverview.png` | §11.4, §11.12 | FI-06 |
| M2 | Payments list | `/finance/payments` | `screens/Payments.png` | §11.12 | FI-01 |
| M3 | Invoices list (Late filter) | `/finance/invoices` | `screens/Invoices.png` | §11.12 | FI-01 |
| I1 | School health: continuous SABER self-assessment | new screen (shell) | `screens/SchoolHealth.png` | §11.17 | IN-01 |
| I2 | Live attendance strip, compact and expanded | `/home` header | `screens/LiveAttendance.png` | §11.18 | IN-02 |
| I3 | Alert: void a receipt | `/finance/payments/$id/receipt` | `screens/VoidReceipt.png` | §11.18 | IN-04 |
| P1 | People: who is in today (People ring), Needs you (most urgent first), teaching load, sections | `/people` | `screens/PeopleOverview.png` | §5.4, §11.19 | PE-04 |
| P2 | Staff list: search and filters, Needs attention, rows grouped by job with exception badges only | `/people/staff` | `screens/StaffList.png` | §5.4 | PE-04, XC-07 |
| P3 | One person: header with status, Call / Message / Record leave, Set up 3 of 4, Records | `/people/staff/$staffId` | `screens/Person.png` | §5.4 | PE-05 |
| P4 | Sign-in and roles: sign-in state, what they do at school vs what they can open in EdForge | `/people/staff/$staffId?tab=access` | `screens/PersonRoles.png` | §5.4 | PE-05 |
| P5 | Leave board with the decision sheet open: request, reason, classes needing cover, this year, Approve / Turn down | `/people/leave` | `screens/LeaveBoard.png` | §5.4 | PE-06 |
| P6 | Record or request leave: who, type, full or half day, BS dates with school days counted, reason | `/people/leave?rec=true` | `screens/RecordLeave.png` | §5.4 | PE-06 |
| P7 | Staff attendance: P / L / ½ / A at 44px each, leave locked in, save bar with counts | `/people/attendance` | `screens/StaffAttendance.png` | §5.4 | PE-01 |
| E1 | Exams this term: term picker, Needs you (marks closing, ready to publish), Coming up, Done | `/academics/exams` | `screens/ExamsList.png` | §11.12 | AC-10, XC-07 |
| E2 | One exam: the five steps (Draft, Scheduled, In progress, Closed, Published), the deadline, marks by grade, one action | `/academics/exams/$examId` | `screens/ExamDetail.png` | §11.12 | AC-10 |
| E3 | Publish results: a sheet with checks (all papers in, cards ready, cards to review) and who will see them | The Publish action on E2 (a sheet; exams have no `?tab=results`) | `screens/PublishResults.png` | §11.18 G-8 (a confirmation, not an alert) | AC-10 |
| E4 | Student profile: header, Call guardian / Family / Take payment, this term (attendance, results, fees), records | `/academics/students/$studentId` | `screens/StudentProfile.png` | §5.3, §11.12 | AC-12 |
| E5 | A student's term results: GPA with the trend, subjects with theory/practical and grade, not graded shown in words, report card PDF | `/academics/students/$studentId?tab=results` | `screens/StudentResults.png` | §5.3, §11.19 K-4 | AC-12, AC-06 |
| F1 | Take attendance: one top bar, back names the class, locked rows | `/academics/classrooms/$id?tab=progress&mode=attendance` | `screens/AttendanceFix.png` | §11.10 | AC-08 |
| G1 | Settings on a phone: You, This school, Organization, each row with its value; Workspace reads "NPR · Nepal time" | `/settings` | `screens/SettingsHome.png` | §11.11 | SH-14 |
| G2 | Preferences: Appearance (Light / Dark / This device), Language, the organization's date order and clock as read-only rows, Start in, email and topics | `/settings/preferences` | `screens/Preferences.png` | §11.11 ST-4, ST-5 | XC-04, SH-15 |
| G3 | School profile: full name wrapping, status and code, real counts, the year as one bar with Today, this school's settings, Pause or close | `/settings/school` | `screens/SchoolPage.png` | §11.2 pattern, §11.5 | SH-11 |
| G4 | School name sheet: full legal name, optional short name with a 22-character count, where each name shows | About the school on G3 (`/settings/school/about`) | `screens/SchoolName.png` | §11.5 | TD-02, TD-06 |
| G5 | Calendar and terms for an open year: months grouped by term, Today marked, exam weeks as rows, Add holiday or event | `/settings/school/year` | `screens/SchoolYear.png` | §11.2 pattern | SH-11, SH-16 |
| G6 | Workspace: what is locked and why, what you can change, a switch for the second calendar | `/settings/workspace` | `screens/Workspace.png` | §11.11 ST-3, DR-003 | SH-10, SH-14 |

## Notes for the implementing agents

- **Route first (DR-029).** Each screen renders at the route in the table. No route changes, except `/schools` (shell, TD-04). Branch with `useIsPhone()` inside the page; desktop stays as it is (P8).
- **Lists.** Every list is a `MobileCardList` of `MobileCardRow`s: title, meta and at most one trailing value or status. A status badge appears only for an exception: Left, Setting up, No phone, Voided. Late invoices carry "N days late" in the status colour instead of a badge.
- **Group headers** are uppercase in `en` only; in `ne` R3-1 removes the caps.
- **Summary groups** take the place of today's bands:
  - Families: "Can the school reach them?";
  - Guardians: the sign-in note;
  - Enrollments: the four-cell row;
  - Payments and Invoices: the month line.

  They use reads the screen already makes. The Enrollments counts load with the list, never as "•••" placeholders.
- **Charts** follow C-1 to C-11 (§11.8):
  - a sentence first;
  - one series in the tint, the named value highlighted;
  - empty tracks labelled "Not marked";
  - an `aria-label` and a hidden value list;
  - SVG only, no chart library on first paint.
- **Sheets.** The admit sheet (S5) is a `Sheet height="auto"`. Its buttons are equal width, and the primary one names the action and the place ("Admit to 5 A"). It writes through the existing enrollment action; nothing new on the server.
- **Attendance (F1).** One 52px top bar, with no shell app bar above it. The back button names the class it came from. Rows marked in another class show "present in Maths" and a lock in place of the P/A/L control, and the bar counts them as "7 marked elsewhere", not "not marked". The save button says how many it saves.
- **Settings (G1–G6).** Every label is the one the live screen already uses, except where noted here.
  - Pushed settings pages drop the tab bar and come back with "‹ Settings".
  - On G1, the first This school row shows the school's name and status in place of "School profile"; the group footer already names the school.
  - Values the organization sets (date order, clock on G2; the locked four on G6) are plain rows with no chevron, so nothing looks tappable that isn't.
  - Segment labels stay short ("Daily", not "Daily summary"); the line under the control says what the choice does.
  - The short name (G4) waits on the backend field (TD-06). Until then the sheet shows only the full name and the §11.5 rule 2 sizing applies.
- **Owner decisions (1 Dec 2026, [plan §5.2](../../hig-implementation-plan.md#52-decisions)).** Collected shows as amounts only: build "NPR 14.6 lakh of 21.5 lakh billed" in place of the "68%", bar or ring on T1, M1 and T2. E5's button is "Print report card". Voiding uses the same alert on desktop.
- **Data gaps.** Insights that need data the backend doesn't send yet are listed in §11.4 (data honesty) and TD-06. Build the rest, and show a gap as plain absence, never as a fake number.

## Feedback rounds

Comment on the canvas, or in the session. Each round updates the canvas, re-exports `screens/`, and lists what changed here and on PR #726.

| Round | Date | What changed |
| --- | --- | --- |
| 3.0 | 30 Nov 2026 | First 12 screens, from the live internal-dev walkthrough and the CEO's feedback on Today, Schools and Organization. |
| 6.0 | 1 Dec 2026 | Settings and the school (round 6): Settings, Preferences, School profile, the school name sheet, Calendar and terms, Workspace. Labels come from the live screens; "Money, dates and numbers" on Workspace becomes "Currency, dates and numbers" (R3-6). |
| 5.0 | 1 Dec 2026 | Exams and student profile (round 5): exams list, one exam, publish results, student profile, a student's results. Exam steps use the product's status words; the report card downloads as a PDF. |
| 4.0 | 1 Dec 2026 | People module (round 4): overview, staff list, person, sign-in and roles, leave board with the decision sheet, record leave, staff attendance. Built to §5.4 and the approved colour system (People plum only on its own data; teal only for actions; neutral faces). |
| 3.4 | 1 Dec 2026 | Colour revision after an independent colour and chart review (`hig-audit/color-review.md`): teal for actions only; area colours on tiles, charts and the light Today moment card; late under 60 days is amber; neutral avatars and info chips; status marks that pass 3:1; SABER levels on a slate ramp. §11.19. |
| 3.3 | 30 Nov 2026 | CEO comments: "Finance", not "Money" (R3-6); one family concept, with Guardians folded into a family screen (R3-7, backend spike BE-01); organization-admin callout on the Schools hub (add schools now; one curriculum and shared fee structures marked Coming). |
| 3.2 | 30 Nov 2026 | CEO comments and references: Your school for one-school admins (T2b); the Academics overview follows the school year with per-person arrange (T3, T3b); School health as a continuous SABER assessment (I1); live strip (I2) and alert (I3) from the Live Activities, Notifications, Alerts, Controls and Top Shelf guidelines. §11.16–§11.18. |
| 3.1 | 30 Nov 2026 | Long school names (CEO comment on T1). Optional short name for phones; without one the title steps 26/22/20px and wraps to 3 balanced lines, never "…"; the collapsed bar uses one line. Rule in §11.5. |
