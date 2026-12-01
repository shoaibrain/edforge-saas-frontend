# EdForge calendar and schedules: design boards

The screens behind the [calendar system spec](../../edforge-calendar-system.md) (round 1) and the [calendar execution plan](../../edforge-calendar-execution-plan.md) (round 2).

- **Interactive canvas:** *EdForge Calendar, Events and Schedules*. It is private; the owner shares the link.
  - C1 and C4 have **theme** (light or dark) and **lang** (`en` or `ne`) tweaks.
  - C11 and C12 have a **theme** tweak.
  - N1, N2 and N3 have a **theme** tweak.
- **`screens/`:** PNG renders. Phones and landscape are at 2×, iPad at 2×, desktop at 1.5×. The `-Dark` and `-Nepali` files are the same boards with the tweak set.
- **`src/`:** the board sources (`.dc.html`) and `canvas.json`. They need the canvas runtime to be interactive; otherwise read them as annotated markup.

**Content and colour:**
- **Dates:** real BS 2083 dates from the repo's converter. Today is Tuesday 16 Mangsir (1 Dec 2026), and Mangsir 2083 has 30 days and starts on a Monday.
- **Holidays:** the public holidays come from the PABSON 2083 seed: Bibah Panchami on 28 Mangsir, New Year (AD) on 17 Poush.
- **Made up:** every person, class and school name.
- **Colour:** follows decision 12 (§11.19 of the HIG system):
  - teal only for things you can tap;
  - violet for exams;
  - plum for staff days;
  - neutral for events;
  - grey fill and the word "Closed" for closed days.

## Round 1: views of the calendar and timetables

The execution plan moves the calendar out of Settings, so the routes for C1, C2, C3 and C11 below are the new homes; the boards themselves are unchanged.


| ID | Board | Size | Route | PNG | Spec |
| --- | --- | --- | --- | --- | --- |
| C1 | School calendar: BS month, AD beside it, term band, Saturday as the day off, the selected day, later this month | 390 × 844 | `/calendar?view=month&date=2083-08-16` (was `/settings/school/year`) | `CalMonth.png`, `-Dark`, `-Nepali` | §3, §4.2, §4.5 |
| C2 | School calendar: agenda from today | 390 × 844 | `/calendar?view=schedule` | `CalAgenda.png` | §3 |
| C3 | Add to a day: what it is, dates, who comes to school, grades, time | 390 × 844 | a sheet over C1 | `CalDaySheet.png` | §4.3 |
| C4 | Class timetable, one day: Sun–Fri pills, period set, breaks, Now | 390 × 844 | `/academics/classrooms/$id?tab=timetable` | `TimetableDay.png`, `-Dark`, `-Nepali` | §3, §4.1 |
| C5 | One period: teacher, room, period set, repeats, placement check | 390 × 844 | a sheet over C4 | `TimetableSlot.png` | §4.3 |
| C6 | Teacher timetable: load, periods per day, free periods | 390 × 844 | `/people/staff/$id?tab=timetable` | `TeacherDay.png` | §3 |
| C7 | Parent portal: Now, the calendar event that changes Friday, today's periods | 390 × 844 | `/parent-portal/schedule` | `ParentDay.png` | §3, §5.2 BE-CAL-3 |
| C8 | Exam routine for one grade | 390 × 844 | `/academics/exams/$id?tab=routine` | `ExamRoutine.png` | §3, §5.2 BE-CAL-2 |
| C9 | Class week, read only | 727 × 400 | C4 turned sideways | `TimetableLandscape.png` | §4.1 |
| C10 | Class week with a free-period popover and one clash | 820 × 1180 | `/academics/classrooms/$id?tab=timetable` | `TimetableIPad.png` | §4.1, §4.3 |
| C11 | School calendar inside Settings, with the month's figures | 1440 × 900 | Superseded by N1 at `/calendar`; the month's figures move to N4 | `CalDesktop.png`, `-Dark` | §3, §4.2 |
| C12 | Resource view: teachers by period, drag to place, hatched cells that can't take the class, clash list, undo | 1440 × 900 | `/academics/timetable` | `ResourceDesktop.png`, `-Dark` | §4.4 |
| C13 | Exam routine matrix: days by grade, shared papers as one block | 1440 × 900 | `/academics/exams/$id?tab=routine` | `ExamDesktop.png` | §3 |

## Notes for the implementing agents

- **Build from the calendar kit, not from these boards' markup.** CAL-0 puts `CalendarMonth`, `AgendaList`, `DayPills`, `PeriodList`, `WeekGrid` and `RoutineMatrix` in `packages/ui`, and the date maths in `@edforge/date-utils`.
- **One week across every timetable board.** C4, C9, C10 and C12 show the same 6 A week (Upper periods Sun–Thu, Fri periods on Friday), and C6 shows the same teacher. Use them as test fixtures that must agree.
- **C5's and C10's placement checks** come from `GET /academics/sections/availability` and the course's `periodsPerWeek`. Nothing new is needed on the server.
- **C7, C8 and C13 wait on backend fields** (BE-CAL-2, BE-CAL-3). Don't ship them with invented times.
- **Desktop routes** keep the existing desktop shells: the Academics sidebar (C12, C13). C11's Settings split view is retired by the execution plan.
- **C11 and C13 carry the review revisions:** no left-edge stripes; events as dots, exam weeks as one continuous band; exam papers with a bar showing how much of the school day they take, and amber only for the paper that has no date.

## Round 2: the calendar app, school year and periods

Boards for the [execution plan](../../edforge-calendar-execution-plan.md) §3 and §4. Today is still Tuesday 16 Mangsir 2083. The figures come from the BS converter and the PABSON 2083 seed: 274 school days in the year, 170 so far, Term 3 with 57 left.

| ID | Board | Size | Route | PNG | Plan |
| --- | --- | --- | --- | --- | --- |
| N1 | Calendar, Month: sidebar (Create, BS mini month, Calendars), toolbar with term and school days, month grid, quick-create popover | 1440 × 900 | `/calendar?view=month` | `CalAppMonth.png` | §3.1, §4.1–4.3; CA-02, CA-06, CA-07 |
| N2 | Calendar, Week: all-day lane, time grid with the school day shaded, timed events, now line, event details | 1440 × 900 | `/calendar?view=week` | `CalAppWeek.png` | §4.2; the target for CA-03T (M4). Its all-day lane and details popover ship earlier |
| N3 | Calendar, Year: 12 BS months with closures, exam days, term labels and school days per month | 1440 × 900 | `/calendar?view=year` | `CalAppYear.png` | §4.2; CA-04 |
| N4 | School year planner: status, figures, 12-month timeline (terms, exam weeks, closures, school days), Term 3 inspector, Plan 2084 | 1440 × 900 | `/academics/setup/year` | `YearPlanner.png` | §3.2; SY-02a to SY-07 |
| N5 | Periods and bells: period sets with days and grades, the day's timeline, periods table | 1440 × 900 | `/academics/setup/periods` | `PeriodsSetup.png` | §3.3; PD-02 to PD-04 |
| N6 | Calendar on a phone: Schedule, pushed from Today | 390 × 844 | `/calendar` | `CalAppPhone.png` | §4.1; CA-05 |
| N7 | Calendar on a phone: the Calendars sheet with layers and how dates show | 390 × 844 | a sheet over N6 | `CalLayersPhone.png` | §4.1; CA-06 |

**Notes for round 2:**

- **N1, N3, N4 and N6 must agree wherever they show Mangsir:** Unit test 3 from 2 to 7 Mangsir, marks due on 17, the early finish and parent–teacher meeting on 19, staff training on 24, Bibah Panchami on 28. Use them as one fixture.
- **N2 is a target, not M1 scope.** Until M4, Week and Day ship as the all-day lane plus a list of timed items (plan §0.8).
- **N4's numbers come from the ledger** (ADR-04 `school-calendar`), never from counting day rows in the browser.
- **N5's days and grades are read only** until BE-CAL-1 gives period sets a day and grade scope (M4).

## Round 3: edge cases

Boards for the [execution plan](../../edforge-calendar-execution-plan.md) §10. They answer HQ's edge-case questions after #731 was approved.

| ID | Board | Size | Route | PNG | Plan |
| --- | --- | --- | --- | --- | --- |
| N8 | Teacher's day across two period sets: Lower and Upper rows in one clock-ordered list, each naming its set; Friday pill marked "Fri set"; a time overlap between Lower P3 and Upper P3 | 390 × 844 | `/people/staff/$id?tab=timetable` | `TeacherSets.png` | §10.1; CAL-B2, BE-CAL-1 |
| N9 | Resource view **by time**: both sets drawn as lanes over a clock axis, teachers placed by real times, the overlap stacked and called out, keyboard focus and the "Move to…" list | 1440 × 900 | `/academics/timetable` | `ResourceSets.png` | §10.1, §10.4; CAL-B3 |
| N10 | Poush 2084 on a phone: 29 days, Magh starting in the last cell, a provisional holiday (outlined and hatched, labelled), its detail card | 390 × 844 | `/calendar?view=month&date=2084-09-14` | `Poush2084Phone.png` | §10.2, §10.3; CA-02 |
| N11 | School year 2084 in planning: 12 month cards with their lengths (Ashadh 32, Poush 29), confirmed vs provisional holidays, and the inspector that applies the confirmed set as a diff, across 3 schools | 1440 × 900 | `/academics/setup/year?year=2084` | `Year2084Planner.png` | §10.2, §10.3; SY-04, SEED-01 |
| N12 | iPad in Split View at two thirds: the compact toolbar, the Calendars sidebar behind a button, and the held-⌘ shortcut panel | 1180 × 820 | `/calendar?view=week` | `IPadSplit.png` | §10.4; CA-10 |

**Notes for round 3:**

- **2084 lunar dates on N10 and N11 are placeholders.** SEED-01 supplies the real set; don't copy these dates into a seed or a test.
- **N8 and N9 show the same overlap** (Bimala Karki, Lower P3 11:35–12:15 against Upper P3 11:45–12:30). Today's server doesn't flag it, because it compares period ids; BE-CAL-1 compares times.
