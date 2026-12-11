# Bell schedules: production check and Ed-Fi gap review (2026-12-11)

Evidence only. This document records what was tested, what was seen and where the code does it.
It proposes no fixes in code; the ranked list at the end is for planning.

- **Tested on:** production `edforge.app`, the test tenant, test school (a middle school used for QA).
  No pilot tenant was opened.
- **Versions:** frontend `cf75aee1` (Vercel production = `origin/main`), backend runner build 38
  (`afc006a1`), which includes the scheduling waves (dated bells, timetable read).
- **Compared against:** Ed-Fi Data Standard v6, Bell Schedule domain (BellSchedule, ClassPeriod,
  Section ↔ ClassPeriod) plus Session from the School Calendar domain.
- **Target shape:** the pilot school's printed BS 2083 calendar and its two routine spreadsheets
  (class routine and teacher load). They were used only to learn the shape of the school day. No
  names from them appear here.
- **Clean-up:** every record created for this check was prefixed `VAL-1211` and deleted afterwards.
  The test school ended with the same 5 bell sets, the same default and the same 2 class periods it
  started with, and the year page showed the same counts (274 school days planned, 35 days closed).

## 1. Summary

**What works.**
- The year planner is fully editable:
  - BS↔AD dates are correct;
  - terms with exam weeks;
  - holidays and breaks;
  - school-day counts update live.
- Bell sets can be created, renamed, set as default and deleted.
- Period overlaps are refused with a clear message.
- The server tells exam days, holidays and weekends apart for any date.
- Classrooms meet in periods on chosen weekdays, and teachers see their day on Today.

**What is broken today.**
1. **Classes show at the wrong time, or not at all** (D1). Bell blocks are matched to class periods
   by number, using three different numbering schemes. On the test school's normal school day, a
   class that meets in "Period 1" disappears from Monday's timetable, and a class in "Period 2" is
   shown at Period 1's time.
2. **"Add Nepal's public holidays" never finds a list** (D2), even though the BS 2083 and 2084 lists
   ship in the backend.
3. **A break named "Tiffin" shows as "Recess"** (D3).

**What the pilot school cannot set up yet.**
- Its two shifts (G1).
- Its 40-minute periods (G2).
- A day that runs past the single school-hours window (G1).
- An exam-week bell (G3).
- A whole-school routine grid with per-teacher period counts (G5).

## 2. Ed-Fi v6 Bell Schedule matrix

Legend: ✅ supported · 🟡 partial · ❌ missing.

### BellSchedule (key: BellScheduleName + School)

| Ed-Fi element | EdForge | Status | Evidence |
|---|---|---|---|
| BellScheduleName (key) | `bellScheduleName` | ✅ | Bell set name on `/academics/setup/periods` |
| School (key) | School-scoped storage key | ✅ | `SCHOOL#{id}#BELL#{id}` |
| ClassPeriod collection (required) | Embedded `classPeriods[]` blocks; `classPeriodId` optional | 🟡 | Blocks are copies, not references; mapping by number is unreliable (D1) |
| AlternateDayName | Stored, no UI | 🟡 | Not editable on the periods page |
| StartTime / EndTime | Derived from blocks | ✅ | "12:15 to 1:00" on the set |
| TotalInstructionalTime | Computed | ✅ | `totalInstructionalTime: 45` in the saved set |
| Date collection | ❌ — `CalendarDate.bellScheduleId` exists server-side, but no screen writes it | ❌ | No frontend writer of `bellScheduleId` on a date |
| GradeLevel collection | ❌ | ❌ | One bell per school per day; per-grade bells not modelled |
| (EdForge extras) | `dayType`, `effectiveDate`/`endDate`, `isDefault`, per-block `dayOfWeek` | — | Not in Ed-Fi; useful |

### ClassPeriod (key: ClassPeriodName + School)

| Ed-Fi element | EdForge | Status | Evidence |
|---|---|---|---|
| ClassPeriodName (key) | `classPeriodName` | ✅ | |
| School (key) | School-scoped | ✅ | |
| MeetingTime collection (StartTime, EndTime, AlternateDayName, OfficialAttendancePeriod) | One `startTime`/`endTime` per period; re-timed by bell blocks | 🟡 | No list of meeting times per period |
| OfficialAttendancePeriod | ❌ | ❌ | Attendance is one mark per classroom per day, not per period |
| (EdForge extras) | `sortOrder`, `periodType`, free-text `periodSet`, `isAcademic` | — | `periodSet` is the only "shift" concept |

### Section ↔ ClassPeriod, and Session

| Ed-Fi element | EdForge | Status | Evidence |
|---|---|---|---|
| Section.ClassPeriod collection | `meetings[{dayOfWeek, classPeriodId}]` | ✅ | 4 of 33 test classrooms have meetings |
| Session (School, SchoolYear, SessionName, BeginDate, EndDate, Term, TotalInstructionalDays) | Terms on the school year; an `AcademicSession` entity exists, but the planner uses terms | 🟡 | Year page: 4 terms, school days per term |
| Session.AcademicWeek | ❌ | ❌ | Not modelled |
| Session.GradingPeriod | Terms double as grading periods | 🟡 | |

### Ed-Fi export

- `toEdFiBellSchedule` (`packages/shared-types/src/mappers/edfi/calendar.mapper.ts:341`) is never
  called.
- It drops AlternateDayName, Date[] and GradeLevel[].
- It counts instructional blocks with `periodType === 'instructional'` (line 346) instead of
  `isAcademic`.
- There are no Ed-Fi mappers for ClassPeriod, Section meetings or Session.

## 3. Pilot fit

| Pilot need | Fit | Notes |
|---|---|---|
| BS 2083 year, Sun–Fri, 4 terms with exam weeks | ✅ Fits | Test school already mirrors it (exam weeks 24–32, 22–30, 21–30, 19–30) |
| Holidays and breaks (summer vacation, Dashain, Tihar, winter vacation, Holi, single days) | 🟡 Workaround | Add by hand; the seeded list is unreachable (D2) |
| Day shift: 7 periods of about 40 minutes from 12:15 | ❌ Gap | 40-minute periods refused on regular days (G2); 4:25–5:00 is past the 4:00 school end (G1) |
| Morning shift from 6:00 | ❌ Gap | Refused: "before school start time 10:00" (G1) |
| Tiffin break after period 4 | 🟡 Workaround | Saves, but shows as "Recess" (D3) and shifts block numbers (D1) |
| Per-class routine (subject + teacher per period, every day) | 🟡 Workaround | Classroom by classroom, in each classroom's week grid; no whole-school grid and no import (G5) |
| Periods per teacher per day | ❌ Gap | Only a weekly count on the teacher's profile and a warning above 30 a week |
| Exam-week bell | ❌ Gap | Exam days get the normal bell (G3) |
| Nursery–UKG on a different day from grades 1–10 | ❌ Gap | No per-grade bells (G4) |

## 4. Production test log

| # | Step | Expected | Observed | Result |
|---|---|---|---|---|
| 1 | Deployed versions | Production = `main` | Frontend `cf75aee1` = `main`; backend build 38 includes scheduling waves | Pass |
| 2 | Year page loads | Year, terms, holidays | 274 school days planned, 4 terms with exam weeks, 35 days closed | Pass |
| 3 | "Add Nepal's public holidays" for 2083 | The seeded list | "There is no public holiday list for 2083 yet." `GET /holiday-seeds?archetype=PABSON&year=2083` returned `{seed:null, appliedFallback:"none"}` | **Fail (D2)** |
| 4 | Add a one-day school holiday on 17 Falgun 2083 | Date reads Mon 1 Mar 2027; counts drop by 1 | Correct date; planned 274→273, closed 35→36, Falgun 24→23 | Pass |
| 5 | Delete it | Counts restored | 274 / 35 | Pass |
| 6 | Blank bell set, first period 12:15–12:55 (40 min) | Saved | 400: "Period 1 duration (40min) doesn't match configured period duration (45min)" | **Gap (G2)** |
| 7 | Same with 12:15–1:00 (45 min) | Saved | Saved; takes effect from tomorrow (`effectiveDate` = next day) | Pass, note |
| 8 | Add break "Tiffin" 1:00–1:20 | Shows "Tiffin" | Server stored "Tiffin"; page shows "Recess" | **Fail (D3)** |
| 9 | Add a period overlapping the break | Refused | "Recess (1:00 to 1:20) is already at that time in this set." | Pass |
| 10 | Morning-shift set from 6:00 | Saved alongside the day shift | 400: "First period starts at 06:00, before school start time 10:00" | **Gap (G1)** |
| 11 | Shift profile on a normal Monday | Default bell; Period 1 → class period "Period 1" | Bell Period 1 → class period "Period 2"; class period "Period 1" unmapped; bell Period 2 unmapped | **Fail (D1)** |
| 12 | Timetable of a class meeting in "Period 1" on Monday | One class 10:00–10:45 | Empty | **Fail (D1)** |
| 13 | Timetable of a class meeting in "Period 2" | 10:50–11:35 | Shown 10:00–10:45 | **Fail (D1)** |
| 14 | Shift profile on an exam-week day | Exam bell | `exam_day`, but bell = normal default | **Gap (G3)** |
| 15 | Whole-school timetable read | One grid for the school | 400: "Give exactly one of teacher=me, staffId, studentId or sectionId" | **Gap (G5)** |
| 16 | Clean-up | Baseline restored | 5 bell sets, same default, 2 class periods; year counts 274 / 35 | Pass |

Not exercised live: teacher-clash refusal and the Today screen for a teacher account. These are
covered by code and unit tests, but no test classroom was changed to trigger them.

## 5. Defects

### D1 — Bell blocks map to the wrong class period (off by one, and breaks shift the count)

- **Where:**
  - `server/application/microservices/identity/src/schools/bell-resolution.ts:54` maps a block to
    the class period whose `sortOrder` equals the block's `periodNumber`, after an explicit
    `classPeriodId`.
  - Three numbering schemes feed it:
    - built-in presets count from 1 and number breaks too
      (`packages/shared-types/src/archetype/bell-schedule-presets.ts:97-100`: Period 1 = 1,
      Recess = 3, Period 3 = 4);
    - bell sets edited on the page count from 0 and number breaks too
      (`apps/shell/src/pages/academics-setup/periods/period-writes.ts:38`,
      `BellSetPanel.tsx:101`);
    - standalone class periods count from 0 (`sortOrder` 0, 1 on the test school).
  - None of the three paths sets `classPeriodId` on the block.
- **Reproduce:**
  1. Use a school whose default bell came from the school-day preset and whose class periods were
     added on the periods page.
  2. Call `GET /schools/:id/shift-profile?date=<a school day>`: bell Period 1 carries the
     `classPeriodId` of the class period named "Period 2".
  3. Call `GET /academics/sections?view=timetable&sectionId=<a class meeting in "Period 1">&date=<that weekday>`:
     the period list is empty.
- **Effect:** teachers' Today and the portals show classes at the wrong time, or drop them. This
  gets worse after every break in the bell.

### D2 — "Add Nepal's public holidays" never finds the seeded list

- **Where:**
  - `apps/shell/src/pages/academics-setup/year/holidays.ts:211-214` calls
    `getHolidaySeeds({ archetype, year })` with no `region`.
  - `packages/shared-types/src/locale/holiday-seeds/index.ts:167` only looks up the archetype seed
    when both `region` and `archetype` are given.
  - Seeds registered: PABSON/NPL 2083 and 2084.
- **Reproduce:** on a PABSON school, open School year, then "Add Nepal's public holidays". The panel
  shows "no public holiday list for 2083 yet".
- **Effect:** every Nepal school types its public holidays by hand.

### D3 — A break's saved name is replaced by "Recess" or "Lunch"

- **Where:** `apps/shell/src/pages/academics-setup/periods/view.ts:78-79` shows the type's label for
  `recess`/`lunch`, whatever name was saved. The page also saves every new break as `recess`
  (`period-writes.ts:15`).
- **Effect:** "Tiffin" and "Tiffin care" both read "Recess".

### Notes (not defects on their own)

- A new bell set takes effect from tomorrow, not today (`effectiveDate` was the next day). The page
  does not say so.
- The header says "School hours 10:00 to 4:00, taken from the sets". The validation actually uses
  the school's own hours (`SchoolConfiguration.startTime/endTime`), which are edited elsewhere.
- Test-school leftovers from earlier QA: three `QA-SCHED-1209 …` bell sets. They were left in place.

## 6. Gaps, ranked for the pilot

| Rank | Gap | Why first | Size (rough) |
|---|---|---|---|
| 1 | **D1** — one numbering scheme for blocks and class periods, or set `classPeriodId` on every block when it is saved | Wrong times on every teacher's Today | S–M (backend + frontend + data repair for existing sets) |
| 2 | **D2** — pass `region` (or let the resolver use the archetype alone) | One-line class of fix; unblocks holiday setup | S |
| 3 | **G1 — shifts**: hours per bell set (or per shift) instead of one school window; let a classroom or grade belong to a shift | The pilot runs two shifts; the morning shift cannot be entered at all | M–L |
| 4 | **G2 — period length**: drop or relax the "equal to `periodDuration` or double" rule for regular days | 40-minute periods are refused | S |
| 5 | **D3** — show the saved name for breaks | "Tiffin" | S |
| 6 | **G3 — exam-week bell**: assign a bell to a date range (the exam week) from the year page; the server already reads `CalendarDate.bellScheduleId` | Exam days run a different day | M |
| 7 | **G5 — whole-school routine**: a school-wide timetable read and grid (class × period, teacher per cell), with periods per teacher per day; optional import from the school's spreadsheet | This is how the pilot plans and checks teacher load | L |
| 8 | **G4 — per-grade bells** (Ed-Fi BellSchedule.GradeLevel) | Lower grades often run a shorter day | M |
| 9 | **G6 — per-period attendance** (Ed-Fi OfficialAttendancePeriod) | Not needed by the pilot today; needed for secondary schools that mark each period | L |
| 10 | **G7 — Ed-Fi export**: wire and fix `toEdFiBellSchedule`; add ClassPeriod, Section meeting and Session mappers; AcademicWeek | Reporting and interoperability, not pilot operations | M |

## Appendix — how the evidence was gathered

- **Browser:** the in-app browser, signed in as a tenant administrator on the test tenant. Pages:
  `/academics/setup/year` and `/academics/setup/periods`.
- **API reads,** with the page's own session:
  - `GET /schools/:id/bell-schedules`;
  - `GET /schools/:id/class-periods`;
  - `GET /schools/:id/shift-profile?date=`;
  - `GET /academics/sections?schoolId=&view=timetable&sectionId=&date=`;
  - `GET /holiday-seeds`.
- **Writes,** all reverted:
  - one school holiday (created, deleted);
  - one bell set with one class block and one break (created, edited, deleted);
  - two refused creates (a 40-minute period and a 6:00 start), which saved nothing.
- **Code:** `origin/main` of both repositories on 2026-12-11.
