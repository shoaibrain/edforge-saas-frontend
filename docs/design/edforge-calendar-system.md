# EdForge calendar, events and school schedules

Revision 1 · 1 Dec 2026 · Owner: Shoaib Rain · Tracking issue: #717

**Covers:** one design for every date and time surface in EdForge.

- The school calendar and holidays
- Class, teacher and parent timetables
- Exam routines

**Sizes:** phone (360 × 740, 390 × 844), phone landscape (727 × 400), iPad (768–1023) and desktop (≥ 1024), in light, dark and Nepali.

**Follows:**
- Apple HIG: Layout, Color, Navigation and Sheets (also popovers and split views).
- The approved colour system (§11.19 of the [HIG system](edforge-apple-hig-system.md)).
- The [implementation plan](hig-implementation-plan.md) and its two lanes.

**Design files:**
- PNGs and sources: [`mobile-prototypes/calendar/`](mobile-prototypes/calendar/README.md).
- The interactive canvas *EdForge Calendar, Events and Schedules*. It is private; the owner shares the link.

**Dates** are real BS 2083 dates from the repo's converter. Public holidays come from the PABSON holiday seed. Every person and school name is made up.

**Superseded in part.** The [calendar execution plan](edforge-calendar-execution-plan.md) moves the school calendar to `/calendar` and the year and periods to Academics › Setup. It replaces the homes given here for C1–C3 and C11, and this document's §6 build plan (CAL-0 becomes its CK tasks, CAL-A1 becomes CA and SY). The views, rules (§3, §4) and timetable boards stay as written.

---

## 0. Decisions in this document

1. **No `calendarkit-pro`: neither `<Scheduler>` nor `calendarkit-pro/core`.** EdForge builds a small calendar kit of its own on `@edforge/date-utils` and the HIG primitives. §1 explains why, and gives the token mapping for the day it might be used.
2. **BS first, AD beside it, everywhere.**
   - The BS day is the large number and the AD day the small one.
   - Months are BS months: 29 to 32 days, not aligned to AD months.
   - The week runs Sunday to Friday. Saturday is shown as the day off, never hidden.
3. **Timetables are periods, not clock hours.**
   - A row is a period: number, start time, subject, teacher and room.
   - Period sets (Lower, Upper, Fri) decide the times, so two classes can be in "period 3" at different times.
4. **One pattern per size:**
   - phones show lists (agenda, one day at a time);
   - landscape and iPad show the week as a grid;
   - desktop adds the resource view and drag-and-drop.
5. **Zero bytes on `/home`.** Every calendar view is a lazy route chunk. The desktop editor (drag-and-drop) is a second lazy chunk that phones never load.

---

## 1. `calendarkit-pro` 2.0.0: honest evaluation

This was read from the npm registry, the GitHub repo and the published `dist` files on jsDelivr. Nothing was installed.

| Question | Finding |
| --- | --- |
| Licence | MIT in `package.json` and `LICENSE`. No paid tier, licence key, watermark or telemetry. The only network call is an opt-in place search to photon.komoot.io, off by default |
| Maturity | One maintainer. 1.1.0 came out in January 2026; then 1.2.0 to 2.0.0, through 13 prereleases, in one week (17–24 Oct 2026). No commits since 24 Oct; 4 open issues. About 1,650 downloads a week |
| Entry points | `calendarkit-pro`: one `<Scheduler>` component. `calendarkit-pro/core`: headless and framework-free (`createCalendar`, `selectMonth`, `selectTimeGrid`, `selectAgenda`, `selectResources`, `layoutDayRow`, `computeDrop`, rrule recurrence, time zones). `calendarkit-pro/react`: hooks plus dnd-kit wiring. `styles.css` |
| Size | Main entry 91.5 kB min+gzip (bundlephobia). The dist is not minified (`index.mjs` 70.9 kB gzip, `core.mjs` 13.4 kB, `react.mjs` 2.4 kB, `styles.css` 10.6 kB). `index.mjs` also carries the whole stylesheet as a JS string, even with `injectStyles={false}`. `<Scheduler>` is one component, so importing it pulls in every view |
| Dependencies | `date-fns` 4, `rrule`, `@dnd-kit/core`, `@dnd-kit/utilities`. **None of these is in EdForge today** |
| BS months (29–32 days) | **Not possible in `<Scheduler>`.** Dates are JS `Date`, all date maths is date-fns, and there is no calendar adapter. `selectMonth` uses AD `startOfMonth`/`endOfMonth`. Day numbers are hard-coded `format(day, "d")`, and there is no slot for header or day cells, so BS numbers can't even be painted over the AD grid without forking |
| Sun–Fri week | Sunday start only through a date-fns locale (`weekStartsOn`). The week view always draws 7 days, and `WorkingHours.days` only shades the rest. Hiding a day works only headlessly (`selectTimeGrid({ days })`) |
| Named periods ("Period 3") | **No.** `slotDuration` must be 5, 10, 15, 20, 30 or 60 minutes on a clock axis. Lower, Upper and Fri periods of different lengths can't be columns |
| Resource view | One day, rows = resources, clock-hour columns |
| Undo | One level (`undoEntry`); no redo |
| Language | Built-in strings in English and French; about 150 overridable keys. No RTL |
| Touch and keyboard | Pointer sensor with an 8 px distance; no long-press. No grid arrow-key navigation, and no keyboard move or resize (only through the form) |
| Lazy loading | Fine: `"use client"`, guarded `window` access, `React.lazy` works |

**Verdict:**
- `<Scheduler>` can't show a BS month, a Sun–Fri week or a period timetable, so it would be the "broken AD-only hack" the brief rules out.
- `calendarkit-pro/core` would leave us drawing every grid ourselves anyway. What's left for it is clock-time event layout, AD recurrence and time-based drag maths, and EdForge needs none of those:
  - school events are whole days;
  - timetables are a weekday × period matrix;
  - drag-and-drop moves a class between cells, not along a time axis.
- Adopting the core would add date-fns, rrule and dnd-kit for code we would not use, and tie us to a single-maintainer project rewritten in a week.

**When to look again:** a future need for clock-time scheduling with recurrence, such as parent–teacher meeting slots booked by the minute. Even then, only `core`, in its own lazy chunk, behind our own grids.

**The token mapping, if `core` or `<Scheduler>` is ever used.** Set these on `.ck-root`. Its rules sit in `:where()`, so ours win. Its dark mode already follows a `.dark` ancestor, which matches our theme.

| `--ck-*` | EdForge token (light / dark) |
| --- | --- |
| `--ck-background` | `--background-secondary` (#FFFFFF / #1A2120) |
| `--ck-foreground` | `--text-primary` (#1D3533 / #E4EDE8) |
| `--ck-muted` | `--background-tertiary` (#E6EAE9 / #283130) |
| `--ck-muted-foreground` | `--text-secondary` (#4E6663 / #B8C7C0) |
| `--ck-border` | `--separator` (#DCE2E0 / #2E3837) |
| `--ck-accent` | `--tint-soft` (#DCEDEE / #1C3537) |
| `--ck-primary` · `--ck-ring` | `--tint` (#2B6F7A / #5FB0B5): actions and focus only |
| `--ck-primary-foreground` | `--on-tint` (#FFFFFF / #0F1715) |
| `--ck-destructive` · `-foreground` | `--state-danger-mark` (#861213 / #BF544B) · `--on-state-danger-mark` |
| `--ck-warning` | `--state-warning-mark` (#C7860A / #FED079) |
| `--ck-event` | By role, never one colour for all: exams `--area-academics-mark`, staff days `--area-people-mark`, fee dates `--area-finance-mark`, other events `--state-neutral-mark` |
| `--ck-event-ink-light` · `-dark` | `--text-primary` light · dark |
| `--ck-radius` | 10px |
| `--ck-font` · `--ck-font-display` | `Inter, 'Noto Sans Devanagari', system-ui` |

---

## 2. What EdForge already has

This was traced from the code on `main` @ `67996169`. The calendar design builds on these and keeps every existing write.

| Area | Today | Where |
| --- | --- | --- |
| BS ↔ AD | `gregorianToBs`, `bsToGregorian`, `getBsMonthDays` (BS 2000–2090) in `@aibrains/shared-types`; wrappers and `formatSchoolDate`, `schoolToday`, `localDigits` in `@edforge/date-utils` | `packages/date-utils/src/{converter,school-date}.ts` |
| Settings | `calendarSystem`, `enableDualDateDisplay`, `weekStartsOn` (school, then workspace) | `packages/config/src/resolved-settings.ts:12-22` |
| School calendar | One row per day (`CalendarDate`) with `calendarEvents[]`. Each event has `eventType` (17 types), `category`, `audience`, `gradeLevelScope`, `isAllDay`, `startTime`, `endTime`. Blocks of up to 45 days. Holidays per year. Terms come from grading periods (`examStartDate`/`examEndDate`) | `ST/schemas/identity/calendar-date.schema.ts`, `calendar-block.schema.ts` |
| Calendar UI | Shell-only `MonthGrid` (BS big, AD small, arrow keys) and `YearStrip`, inside the year setup steps. Saving always sends `isAllDay: true`, and never writes `category` or `gradeLevelScope` | `apps/shell/src/components/calendar/**`, `pages/settings/school/year/**` |
| Periods | `ClassPeriod` with times, type and a free-text `periodSet` ("Lower", "Upper", "Fri"). `BellSchedule` with embedded periods and `dayOfWeek[]`. PABSON preset: 7 × 45 min from 10:00, recess 11:30, lunch 13:15, finishing 16:00, Sun–Fri | `ST/schemas/identity/{class-period,bell-schedule}.schema.ts`, `ST/archetype/bell-schedule-presets.ts` |
| Timetable | A section's `meetings: [{dayOfWeek, classPeriodId}]`, teacher(s) and room (`locationId`). Server rules `SECTION_TEACHER_CLASH`, `SECTION_ROOM_CLASH`, `SECTION_TEACHER_OVERLOADED` (> 30). Availability via `GET /academics/sections/availability`; dry run via `POST /academics/sections/check` | `ST/schemas/academics/course-section.schema.ts`, `BE/academics/src/sections/*` |
| Timetable UI | Only the classroom form's `WeekGrid` (it picks meetings). No class, teacher, room or student week view. `WeekTimetable` (Mon–Fri) is exported but never rendered | `packages/ui/src/components/guided-form/WeekGrid.tsx` |
| Exams | The exam has dates only. Papers (`ExamCourse`) have **no date, time, room or invigilator** | `ST/schemas/academics/exam-course.schema.ts` |
| Portal | `ParentSchedulePage` draws a Mon–Fri week from the default bell schedule. The student-sections response has no periods, so it is likely always empty. `PortalCalendarGrid` is Gregorian, Sun–Sat | `apps/shell/src/pages/parent-portal/**` |
| Libraries | FullCalendar 6 (five packages) is in `apps/shell/package.json`, but nothing imports it. An 832-line `fullcalendar-theme.css` is imported nowhere. No date-fns or dnd-kit | `apps/shell/package.json:30-34` |

**Two spellings of the same months:**
- `formatSchoolDate` uses the shared-types names: Baishakh; ne आश्विन, पौष, फाल्गुन.
- `MonthGrid` uses `packages/date-utils/src/constants.ts`: Baisakh; ne असोज, पुष, फागुन.
- Weekday short names in Nepali exist three ways.

One source is required (decision C-D1).

---

## 3. The views

| ID | View | Where it lives (route) | Size | PNG |
| --- | --- | --- | --- | --- |
| C1 | School calendar: BS month, term band, the selected day, later this month | Settings › Calendar and terms → a month (`/settings/school/year?month=2083-08`) | Phone | `CalMonth.png`, `-Dark`, `-Nepali` |
| C2 | School calendar: agenda from today, grouped by week and month | Same, Agenda | Phone | `CalAgenda.png` |
| C3 | Add to a day: holiday, school event or staff day; who comes to school; grades; time | A sheet over C1 or C2 | Phone | `CalDaySheet.png` |
| C4 | Class timetable, one day: Sun–Fri pills, period set chip, periods with breaks, Now | Classroom › Timetable (`/academics/classrooms/$id?tab=timetable`) | Phone | `TimetableDay.png`, `-Dark`, `-Nepali` |
| C5 | One period: teacher, room, period set, repeats, the placement check, Edit timetable | A sheet over C4 | Phone | `TimetableSlot.png` |
| C6 | Teacher timetable: load against the limit, periods per day, classes and free periods | Staff profile › Timetable (`/people/staff/$id?tab=timetable`) | Phone | `TeacherDay.png` |
| C7 | Parent portal: Now, the next calendar event that changes the day, today's periods | `/parent-portal/schedule` (and `/student-portal`) | Phone | `ParentDay.png` |
| C8 | Exam routine for one grade, a day per row | Exam › Routine (`/academics/exams/$id?tab=routine`) | Phone | `ExamRoutine.png` |
| C9 | Class week, read only | C4 turned sideways | Landscape | `TimetableLandscape.png` |
| C10 | Class week with a free-period popover and a clash | `/academics/classrooms/$id?tab=timetable` | iPad | `TimetableIPad.png` |
| C11 | School calendar month inside the Settings split view, with the month's figures | Settings › Calendar and terms | Desktop | `CalDesktop.png`, `-Dark` |
| C12 | Resource view: teachers (or classes, rooms) by period for one day. Drag to place, hatched cells that can't take the class, clash list, undo | `/academics/timetable` | Desktop | `ResourceDesktop.png`, `-Dark` |
| C13 | Exam routine matrix: days by grade, papers shared across grades as one block | Exam › Routine | Desktop | `ExamDesktop.png` |

**How they connect:**
- **Calendar:** G5 (round 6, the year as months by term) → tap a month → C1. C1 ⇄ C2 by a segmented control; a day → C3.
- **Timetables:** the classroom → C4 → a period → C5 → "Edit timetable" opens today's classroom form.
- **Teachers and parents:** the staff profile's Records → C6. The parent portal → C7.
- **Exams:** E2 (one exam) → C8.
- **Calendar events reach timetables:** the 19 Mangsir early finish shows on C4, C7 and C11.

---

## 4. Rules

### 4.1 Layout and navigation (HIG Layout, Navigation)

**Compact width** (phones, portrait), one day or one list at a time:
- C1, C2: month or agenda.
- C4, C6, C7: a day.
- C8: one grade.

A segmented control switches views of the same content (Month | Agenda). Day pills switch the day. Swipe left and right also moves between months and days, but the buttons and pills are the primary controls.

**Landscape phone** (C9):
- The week as a read-only grid that fits without scrolling sideways (safe-area insets of 48 px each side).
- Turning back upright returns to the same day.

**Regular width:**
- **iPad** (C10): the week grid. Editing a free period opens a popover anchored to the cell (HIG: popovers on iPad, sheets on iPhone).
- **iPad in landscape at 1024 or wider, and desktop:** the desktop layout. Settings stays a split view with its sidebar (C11).

**Bars:**
- Pushed views keep one bar with "‹ Parent".
- Sheets have Cancel and Add (C3) or two equal buttons (C5).
- Plan §1.3 decides the chrome:
  - C4, C6 and C8 are focused sub-pages of a record, so there is no tab bar.
  - C1 and C2 are Settings sub-pages, so no tab bar either.

### 4.2 Colour (HIG Color, decision 12)

| Thing | Colour | Why |
| --- | --- | --- |
| Today | `--cal-today` (`--tint`) circle, `--on-tint` number, a halo ring (SET-A5) | The one place to look first; the halo keeps it apart from the filled marks |
| Now (the current period) | The same inverted colour as Today. In grids (C9, C10), the cell itself inverts and a thin bar along its bottom fills as the period passes. In lists (C4, C6), the period number becomes a ring that fills with the elapsed time, and the row ends with "25 min left". In the resource view (C12), the period's column header carries it, since every teacher is in that period. C7 puts the same bar in its Now card. Never a coloured stripe down one edge | Tells you where you are and how long is left in one glance, in the same visual language as Today, and works in dark |
| Selected day or cell, drop target | `--tint` ring, `--tint-soft` fill | A control state |
| Exam days and papers | `--area-academics-*` (violet fill or band, tag); a monthly test is the soft violet with a violet ring | Academics' own data |
| Staff days | `--area-people-*` (plum soft fill, dot, chip) | People's own data |
| School events | `--cal-event` green dot under the number | Adds to any mark without replacing it |
| Holidays and closed days | `--cal-holiday-bg/fg` coral fill and ink; the words "school closed" | Warm, not error red (amends K-11), said in words |
| Vacations | `--cal-vacation-bg/fg` sky fill and ink | A school break reads apart from a festival |
| Short days | `--cal-short` amber lower half, `--cal-short-fg` number | Early release or late start |
| Saturday (weekly day off) | `--text-tertiary` number, no fill | Different from a holiday |
| Clash | `--state-danger-*` with the reason in words | An error that blocks saving (server `SECTION_TEACHER_CLASH`) |
| Under-placed course, near the load limit | `--state-warning-*` | A warning |
| Term band, year bar | Level ramp `--level-2` on `--track` | Structure, not status |
| Subjects | Neutral cells; the name is the label | No colour-per-subject rainbow: with 8 to 12 subjects, colours stop meaning anything |

**Day marks (SET-A5, owner decision O-3).** `markOf` in `packages/ui/src/components/calendar/marks.ts` turns a date's
`eventType`, `blockDescriptor`, `isHoliday`, `isInstructionalDay` and weekend into one mark, by priority: vacation ›
holiday › exam › staff only › monthly test › short day › weekly off. A closed day beats the exam week around it, and an
event only adds the dot. Each mark's words are in the day's accessible name ("Holiday, school closed: Dashain"), and
`CalendarKey` shows the shared key in 11 px words with 10 px swatches. Every ink holds 4.5:1 on its fill, and the
event dot 3:1 on the cell (`packages/theme` contrast test). Finance colours are unchanged.

### 4.3 Sheets and popovers (HIG Sheets)

- **C3 (add to a day):**
  - A large sheet with Cancel and Add in its bar.
  - "What is it?" is a segmented control: Holiday, School event, Staff day. Exam weeks come from terms and aren't added here.
  - "Who comes to school?" is a radio list that sets the event type and audience:
    - nobody → `holiday`;
    - staff only → `teacher_only`;
    - everyone, classes end early → `early_release`;
    - everyone, a normal day → `school_program`.
  - Grades → `gradeLevelScope`; time → `isAllDay`/`startTime`/`endTime`. **These fields exist in the schema already**: this is frontend work only.
- **C5 (one period):** a medium sheet. It shows the placement check from the course's `periodsPerWeek` and suggests a free cell from `/academics/sections/availability`. "Edit timetable" opens the existing classroom form, so no second editor is built for phones.
- **C10 (iPad popover):** anchored to the empty cell. Choices come from the availability read: "Fits", or why not ("Busy with 9 B this period").

### 4.4 Drag-and-drop and undo (C12, desktop only)

- **Dragging:**
  - Drag a class card from "Not placed", or from a cell, onto a cell.
  - Valid targets get a teal ring.
  - Cells that can't take the class are hatched with a reason ("9 B busy"), computed from the availability read before the drag starts.
- **Every drop:** a dry run (`POST /academics/sections/check`), then the save, then a toast with **Undo**. `useHigToast` already supports `onUndo`. Undo keeps a stack for the session, not a single entry.
- **Keyboard and screen readers:** each card has a "Move to…" action that opens a `PickerSheet` of valid cells. Drag-and-drop is never the only way.
- **Clashes:** they list under "Needs fixing" and block nothing else. The server keeps refusing a clash on save, as today.

### 4.5 Nepali, numbers and names

- **Digits:** Devanagari in `ne` (`localDigits`), including AD dates and times (C1-Nepali, C4-Nepali). They are never mixed with Latin (XC-09).
- **Month and weekday names:** from ONE table in `@edforge/date-utils` (decision C-D1). Short weekday headers drop "बार" (आइत … शनि).
- **No uppercase or tracking in `ne`** (R3-1).
- **"Period" is घण्टी in `ne`.** Recess is टिफिन and lunch is खाजा (C4-Nepali).
- **Records stay as typed.** Event names, subjects, people, rooms and period-set names show as the school typed them, in either language (Preferences says so).

### 4.6 Data honesty

Only these show today:
- events with the fields stored;
- periods and meetings;
- the exam window and the exam's dates.

A view whose data does not exist yet stays out of the app until the backend asks in §5.2 land:
- the exam routine (C8, C13) needs paper dates;
- the portal schedule (C7) needs periods in the student-sections read.

The views are never filled with invented times.

### 4.7 Bandwidth

| Chunk | Contents | Budget (gzip) | Loads on |
| --- | --- | --- | --- |
| `calendar-core` (in `@edforge/date-utils`) | `bsMonthMatrix`, `schoolWeek`, `periodDay`, `nowPeriod` (pure) | ≤ 3 kB | Any calendar view; Teacher Today's "Next period", once data exists |
| `calendar-views` | `CalendarMonth`, `AgendaList`, `DayPills`, `PeriodList`, `WeekGrid` | ≤ 15 kB | C1–C11 |
| `timetable-editor` | `ResourceGrid` and its drag-and-drop | ≤ 30 kB (dnd-kit core about 10 kB included) | C12 only, desktop only |
| `/home` | none of the above | **0** | — |

Delete the unused FullCalendar packages and `fullcalendar-theme.css` in the first slice (§6), so nobody imports them by accident.

---

## 5. Data model: what's ready, what's missing

### 5.1 Ready (frontend-only work)

- **Event audience, grade scope, times and category** (`calendarEventSchema`). C3 writes them; C1, C2, C7 and C11 read them.
- **Blocks** of up to 45 days, drawn as bands. On desktop you drag across days to add one.
- **Sections:** meetings, teacher, room and `periodsPerWeek`. Availability and dry-run checks, for C4, C5, C6, C9, C10 and C12.
- **Holidays from the archetype seed:** PABSON 2083 has 6 blocks and 13 single days.

### 5.2 Backend asks (to file against shoaibrain/edforge)

| # | Ask | Unblocks |
| --- | --- | --- |
| BE-CAL-1 | **Period sets get days and grades.** Today `periodSet` is a label. Give each set its weekdays and grade levels (for example a `BellSchedule` per set with `dayOfWeek[]` and `gradeLevels[]`). Check clashes by **time overlap**, not period id: a teacher in "Lower P3 11:35" and "Upper P3 11:45" is a clash today and goes unflagged | The editors offer only the right periods per day and grade; correct clash checks across sets (C6, C10, C12) |
| BE-CAL-2 | **Exam paper schedule** on `ExamCourse`: `date`, `startTime`, `endTime`, `gradeLevels`, `locationIds`, `invigilatorStaffIds`, and optional `parts` (theory and practical times) | C8, C13; exam days on the calendar |
| BE-CAL-3 | **Student sections read** returns `meetings`, period times and the room | C7, a student's week |
| BE-CAL-4 | **Sections by teacher**: confirm `GET /academics/sections?staffId=&termId=` returns meetings. If not, add it | C6 (People reads it) |

---

## 6. Calendar build plan

> Replaced by the [execution plan](edforge-calendar-execution-plan.md#6-execution-plan) §6. CAL-A2 and CAL-B1–B4 carry over unchanged; CAL-0's timetable building blocks are its CK-08.

The same two lanes and folder ownership as the [implementation plan](hig-implementation-plan.md#31-two-lanes):
- **Lane A** owns `packages/**`, `apps/shell/**` and `apps/finance/**`.
- **Lane B** owns `apps/academics/**` and `apps/people/**`.

Calendar slices start after each lane's current slice merges. They follow the plan's §2 rules: route first, desktop unchanged, delete in the same PR, gates and packet.

### 6.1 Slices

| Slice | Lane | Builds | Files (owns) | Deletes | Needs |
| --- | --- | --- | --- | --- | --- |
| **CAL-0 Calendar kit** | A | `@edforge/date-utils`: `bsMonthMatrix(year, month, weekStartsOn)`, `schoolWeek(schoolDays)`, `periodDay(sections, periods, weekday)`, `nowPeriod`; one month and weekday name table (C-D1). `packages/ui/src/components/calendar/`: `CalendarMonth` (compact and full sizes, marks, term band, today, selected, arrow keys), `AgendaList`, `DayPills`, `PeriodList`, `WeekGrid` (view mode; edit mode replaces `guided-form/WeekGrid`), `RoutineMatrix`; the `--cal-*` component tokens mapped as in §4.2 | `packages/date-utils/src/calendar/**`, `packages/ui/src/components/calendar/**`, one export block each, tests | `WeekTimetable` (unused); the FullCalendar packages and `fullcalendar-theme.css`; the duplicate month names in `date-utils/constants.ts` | F0b tokens |
| **CAL-A1 School calendar** | A | C1, C2, C3 on phones; C11 on desktop (Month and Agenda; Year = the round 6 G5 list). C3 writes audience, grades and time | `apps/shell/src/pages/settings/school/year/**`, `components/calendar/**` | Shell `MonthGrid`, `calendar-model.ts`, `CalendarLegend` (replaced by `CalendarMonth`); the teal and gold calendar classes | CAL-0 |
| **CAL-A2 Portal schedule** | A | C7 for parent and student portals; the portal month moves to `CalendarMonth` (BS, Sun–Fri) | `apps/shell/src/pages/{parent,student}-portal/**`, `components/portal-shared/**` | `PortalWeekTimetable` (Mon–Fri), `PortalCalendarGrid` (Gregorian) | CAL-0, BE-CAL-3 |
| **CAL-B1 Class timetable** | B | C4, C5 (phone), C9 (landscape), C10 (iPad) on a new `?tab=timetable` for classrooms; free-period choices from availability | `apps/academics/src/components/classrooms/timetable/**`, the tab entry, `academics.json` → `classrooms.phone.timetable` | — | CAL-0 |
| **CAL-B2 Teacher timetable** | B | C6 as a Records row on the person page (B1's P3) at `?tab=timetable`; load against the limit | `apps/people/src/components/timetable/**`, `people.json` | — | CAL-0, BE-CAL-4 |
| **CAL-B3 Resource view** | B | C12 at a new `/academics/timetable`. The legacy `/timetables` and `/scheduling` redirects (`apps/academics/src/router.tsx:226-290`) point there instead of to classrooms. Desktop only; a phone opening it gets the classroom list | `apps/academics/src/routes/timetable/**`, `components/timetable-editor/**` (lazy), the route entry | — | CAL-0, B1; BE-CAL-1 for cross-set clashes |
| **CAL-B4 Exam routine** | B | C8, C13 on a new `?tab=routine` for exams; exam days on the calendar | `apps/academics/src/components/exams/routine/**`, `lib/exams/search.ts` (`DETAIL_TABS`) | — | CAL-0, BE-CAL-2 |

### 6.2 Order

```
Lane A   (current slice) ──► CAL-0 ──► CAL-A1 ──► CAL-A2 (when BE-CAL-3 lands)
Lane B   (current slice) ─────────────► CAL-B1 ──► CAL-B2 ──► CAL-B3 ──► CAL-B4 (when BE-CAL-2 lands)
                                        └ needs CAL-0 merged
```

**Files and routes:**
- **No file overlap.** The calendar components live in `packages` (Lane A). Lane B only consumes them; a missing prop goes to Lane A as in plan §3.3.
- **Route additions** follow plan §2.1, one each:
  - `?tab=timetable` on classrooms;
  - `?tab=timetable` on staff;
  - `?tab=routine` on exams;
  - `?month=` on the school year page;
  - the new `/academics/timetable`, with the legacy redirects re-pointed to it.

### 6.3 Done when (every calendar slice)

- **Sizes, themes and languages:** each view matches its PNG at its size, with no sideways scroll at 360 × 740, in light, dark and `ne`.
- **Bandwidth:** `/home` loads no calendar code (check the network panel), and every chunk stays within its budget in §4.7.
- **Dates:** BS dates come from the converter, with a 32-day month (Ashadh 2083) and a 29-day month (Poush 2084) covered in tests.
- **Week:** Saturday shows as the day off, and Sunday starts the week.
- **Desktop:** the desktop views keep working, and drag-and-drop has a keyboard path.
- **Gaps:** gaps show as absence, not invented times.

---

## 7. Decisions for the owner

| # | Question | Recommendation |
| --- | --- | --- |
| C-D1 | Nepali month spellings: असोज, पुष, फागुन (the date-utils copy, common usage) or आश्विन, पौष, फाल्गुन (shared-types, formal)? English: Baisakh or Baishakh? | One table in `@edforge/date-utils`, using common usage (असोज, पुष, फागुन, Baisakh), since parents read it daily. Formal spellings only on government exports, through the shared-types names |
| C-D2 | Who can add holidays and events: admins only, or also principals? | Principals for their own school; admins for every school (matches `settings:school`) |
| C-D3 | Teacher timetables: does a teacher see colleagues' timetables? | Yes, read-only, for finding cover. Only admins and principals edit |
| C-D4 | Add dnd-kit (about 10 kB gzip, in the desktop editor chunk only), or hand-write pointer drag? | dnd-kit: it handles touch and keyboard sensors and screen-reader announcements, and costs nothing outside C12 |
