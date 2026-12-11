# Academics Setup — hot sprint plan (SET)

**Status:** plan only, for owner approval. No code ships with this document.
**Design (approved):** Academics Setup canvas, https://claude.ai/artifact/ARCnxS8n1AxDf1ZiMfQe5P
(boards D1–D5, D4b, F1–F3, phone 1–10 + 3b, C1, P1).
**Direction doc (approved):** `academics-setup-redesign-direction-2026-12-11.md` (shared session notes; its
asks B-1…B-6 and decisions D-1…D-8 are referenced below).
**Backend:** `shoaibrain/edforge` `main` at `0ad00059`, which contains `5f844aaa` (#1638 bell schedules and
shifts, #1650 block delete restores dates). Live in prod (deploy builds #40, #42).
**Frontend base:** `origin/main` at `cf75aee1`. The V1 close-out integration branch (#783, PR #976) is
already merged; S5 (year planner with writes) shipped.

---

## 1. Sprint goal

An admin or principal sets up a school's year, grades and classes, school day (two shifts, bell sets,
special days) and rooms in one guided place, on phone, tablet and desktop. Every teacher, leader, staff
member, student and parent sees their day, week, month, term and year from one calendar built on the
same data. Everything is built on the bell-schedule API that #1638/#1650 shipped, Ed-Fi-aligned, with
no client-side recomputation of what the server already resolves.

### Success criteria

1. `/academics/setup` is one hub with four steps (year, classes, day, rooms) and live status. The old
   `/setup/grades` and `/setup/periods` URLs redirect.
2. A two-shift school (morning Playgroup–UKG, day for the rest) can be set up end to end without
   touching a free-text period name. Blocks are mapped by `classPeriodId` from a picker.
3. "What does today look like" always comes from `GET /shift-profile` (and `gradeBells`). The UI
   shows the bell's `source` ("Set for this date" or "School default").
4. A bell can be pinned to a date range of up to 100 days and cleared again. Pinned days are marked.
5. Leaders see the whole-school timetable with teacher load. Non-leaders never see the entry.
6. Every destructive action follows the P1 confirm tiers, and every server refusal on these routes maps
   to a plain-words message in `en` and `ne`.
7. No pilot write, no `generate-calendar` call from any routine flow, no fake figures.

### Definition of done (per unit)

- Route → component traced and named in the commit (CLAUDE.md "route→component trace").
- Typecheck, lint and the touched packages' vitest are green. Each check is run where it can run
  (§9 explains how each gate is verified while Actions is blocked).
- Strings in `en` and `ne` in the same commit; BS dates; Nepali digits under `ne`.
- Production tokens only (never canvas hex); 44 px touch targets; VoiceOver/keyboard path for every
  drag interaction.
- Request budget unchanged or lower (`e2e/request-budgets.json` only goes down).
- No `isActive` shown to operators, no IEMIS or other archetype terms in generic UI, no "Export to
  Ed-Fi" button.

---

## 2. What the brief says vs the code (verified on `0ad00059`)

The brief is accurate. The differences below are what the build must follow ("the code wins").

| Brief says | Code says | Consequence |
| --- | --- | --- |
| `toEdFiBellSchedule` is in `schedule.mapper.ts` | `calendar.mapper.ts:371` | Docs only |
| Error envelope: branch on `code ?? errorCode` | `errorCode` is **also** the generic HTTP status name on every error (frontend `packages/api-client/src/errors.ts:7`: "never branch on it"). Domain `errorCode` values are only `BLOCK_CONFLICTS_OPERATOR_DATES` (`calendar-block.service.ts:185,331`) and identity `NO_CURRENT_AY` (`academic-years.service.ts:340`); `SCHOOL_ID_MISMATCH` sends both | SET-A2 reads `code` first, then `errorCode` **only if it is a known domain code** (allow-list), never an HTTP status name |
| Bell not found → `BELL_SCHEDULE_NOT_FOUND` | Only from calendar-date writes (`calendar-date.service.ts:613`). The bell service's own 404 is a plain message (`bell-schedule.service.ts:461`) | Map by status 404 + route, not by code, for bell GET/PATCH/DELETE |
| `CLASS_PERIOD_IN_USE` has `sectionCount` | It can be `null` when the count failed (`class-period.service.ts:269`) | Copy without a number when null |
| `set-default` permission | `scheduling:edit` (`bell-schedule.controller.ts:163`) | Matches the brief |
| Role defaults | `DEFAULT_ROLE_PERMISSIONS` (`role-assignment.entity.ts:234`): only Principal has `scheduling:create/delete`; VicePrincipal has `scheduling:view,edit` | "Add shift" and "Delete" are Principal/TenantAdmin only; a VP can edit |
| Calendar-dates routes | Also `POST /calendar-dates`, `POST /calendar-dates/bulk`, `GET /holidays` | Not used by this sprint |
| shift-profile `gradeBells` | Empty array (not absent) when `gradeLevel` is given (`shift-resolver.service.ts:186`) | Treat `[]` and absent alike |
| Published types | `@aibrains/shared-types` latest on npm is `0.114.3`; `main` still says `0.114.3`; the #1638 shapes are in source | Owner publish **O-1** (§7) |

### Backend asks from the direction doc, re-mapped

| Ask | State on `0ad00059` | This sprint |
| --- | --- | --- |
| #1640 block `classPeriodId`, #1642 any length, #1643 bell on a date range, #1644 whole-school timetable, #1647 shifts | **Shipped** | Built on |
| B-1 bulk "classes for a grade" | Absent | **Dropped.** The owner chose to send "Add a classroom" to the Classrooms create form, prefilled (canvas F2) |
| B-2 keep ClassPeriods in step with shift blocks | Partly solved by `classPeriodId` mapping and `periodSet` | Client keeps them in step (SET-B6). Ask stays open as a nice-to-have |
| B-3 derive school hours from shifts | Absent. Ungraded bells are still checked against CONFIG hours | Show the server message as is. Ask stays open |
| B-4 one session per term | Absent | Out of scope. UI keeps hiding sessions (D-5) |
| B-5 calendar PDF | Absent | "Print calendar" and "Download PDF" are **not built**; the ⋯ menu ships without them (no dead items) |
| B-6 `?dryRun=true` + restore list | Absent (only `DELETE /schools/:id?dryRun`) | P1 tier 2 builds impact from reads the client already has. The 30-day restore copy is **left out** until B-6 |
| Ed-Fi export endpoint | Absent (mappers only) | No export UI |

---

## 3. What the frontend already has (reuse, don't rebuild)

| Need | Already on `origin/main` |
| --- | --- |
| HTTP client, error reader | `packages/api-client/src/index.ts` (`apiGet/Post/Patch/Delete`), `errors.ts` (`readApiError`, `isCode`, `retrySingleHolder`) |
| Bell sets, class periods | `apps/shell/src/hooks/useBellSchedules.ts` (`bellScheduleKeys`), `services/bell-schedule.service.ts` (setDefault, preset); `hooks/useClassPeriods.ts`, `services/class-period.service.ts` |
| Calendar dates, blocks | `services/calendar.service.ts` (`updateCalendarDate`, `bulkUpdateCalendarDates` — **no caller today**; blocks CRUD); `hooks/useCalendar.ts` (`calendarKeys`) |
| Year, terms, holidays, rollover | `pages/academics-setup/year/*` (`usePlannerData`, `terms.ts`, `holidays.ts`, `status.ts`, `nextYear.ts`) + tests (S5) |
| Periods page | `pages/academics-setup/periods/*` (BellSetPanel, PeriodPanel, `sets.ts`, `period-writes.ts`) + tests |
| Grades, rooms | `pages/academics/grades.tsx` (PATCH grade-levels), `pages/academics/rooms.tsx`, `hooks/useLocations.ts`, `RoomsCard.tsx` |
| Grade options | `apps/academics/src/hooks/useGradeOptions.ts:42` `useSchoolEnabledGradeOptions` (**academics app only**) |
| Timetable | `services/home.service.ts:298` (`teacher=me` only); client-side load in `apps/academics/src/lib/classroom-rules.ts:217` |
| Permissions | `@edforge/abac` `usePermission`, `can()`; `components/secure/RequirePermission.tsx` |
| Calendar kit | `packages/ui/src/components/calendar/*` (MiniMonth, MonthView, WeekView, DayView, YearView, CalendarShell, CalendarToolbar, LayerList, PeriodList, AgendaList, EventChip) and the `/calendar` route (`apps/shell/src/pages/calendar/*`, `lib/calendar/*`) |
| Forms, sheets, confirm, toast | `packages/ui` guided-form (GuidedFormLayout, FormStep, OptionCardGroup, SummaryRail, CheckList), `Sheet`, `page-kit/ConfirmSheet`, `hig/toast` (`onUndo`), `SegmentedControl`, `IconChip`, `MobilePageFrame` |
| Phone chrome | `PhoneDock.tsx` (pushed: back + `primaryAction`), `usePhoneChrome` |
| Redirects | `apps/shell/src/router/legacy-redirects.ts` (`legacyPaths`, `legacyTarget`) |

`generateCalendar` exists in `calendar.service.ts:139` with **no caller**. It stays that way (§6).

---

## 4. Units, in order

Each unit is one PR-sized commit (or a few, each green). IDs are `SET-<phase><n>`. LOC is a rough
production + test delta.

### Phase A — Foundations (shared, no screen changes)

#### SET-A1 Scheduling types (mirror, then swap)
- **Scope:** `packages/types/src/scheduling.ts` (new). Mirror types and zod-free TS shapes for:
  - bell `gradeLevels`, `startTime`/`endTime`, `dayType`;
  - block `classPeriodId`, `periodType`;
  - ClassPeriod `periodSet`;
  - shift-profile response incl. `bell.source` and `gradeBells`;
  - bulk-update `{from,to}` and `{updated,skipped}`;
  - timetable `teacherLoad`, `nextCursor`, `coverUnavailable`;
  - block delete `{deletedChildren}`.

  Each type carries a `// swap: @aibrains/shared-types 0.115.0` marker, plus one compile-time test
  asserting shape parity once the package lands.
- **Endpoints:** none. **Depends:** none. **Tests:** type tests. **Risk:** low.
- **Must not touch:** the `zod ~3.24.4` pin; `@aibrains/shared-types` imports elsewhere.
- **LOC:** +180.
- **Swap step (SET-A1b, after O-1):** bump `^0.114.3` → `^0.115.0` in every package that pins it,
  delete the mirror, and run typecheck. LOC −150.

#### SET-A2 Scheduling error map
- **Scope:** `packages/api-client/src/errors.ts` gains `readDomainCode(err)`. It returns `code`, else
  `errorCode` only when it is in `DOMAIN_ERROR_CODES` (`BLOCK_CONFLICTS_OPERATOR_DATES`,
  `NO_CURRENT_AY`, `SCHOOL_ID_MISMATCH`). It **never** returns an HTTP status name.
- `apps/shell/src/lib/scheduling/errors.ts` maps each code to an i18n key. It covers:
  - `BELL_DEFAULT_HAS_GRADES`;
  - `BELL_SCHEDULE_IN_USE`, by `reason`;
  - `BELL_UNKNOWN_GRADE`, with `meta.gradeLevels`;
  - `BELL_GRADE_CONFLICT`, with `meta.bellScheduleId` turned into a link;
  - `BELL_HOURS_INVALID`;
  - `BELL_PERIOD_DUPLICATE_CLASS_PERIOD` and `BELL_PERIOD_UNKNOWN_CLASS_PERIOD`;
  - `CLASS_PERIOD_IN_USE` (`sectionCount` may be null);
  - `BELL_SCHEDULE_NOT_FOUND`;
  - `BLOCK_CONFLICTS_OPERATOR_DATES`, with `details.conflictingDates`;
  - `TIMETABLE_SCOPE` and `TIMETABLE_STAFF_ONLY`;
  - `INVALID_TIMETABLE_QUERY`, with `meta.fields`;
  - `SCHOOL_ID_MISMATCH` and `NO_CURRENT_AY`.

  Uncoded 400s and 409s (overlap, school hours) show the server `message` as is. A stack trace is
  never shown.
- **Depends:** none. **Tests:** a table-driven unit test per code, plus HTTP-name `errorCode` → `null`.
- **Risk:** medium (shared package; existing `isCode` callers keep working because `code` still wins).
- **Must not touch:** the 401/403 interceptors, `retrySingleHolder` behaviour.
- **LOC:** +220.

#### SET-A3 Scheduling API client and query keys
- **Scope:** extend the existing shell services, without new parallel clients:
  - `bell-schedule.service.ts`: `effectiveOn` and `gradeLevels`/hours on create and PATCH;
  - `calendar.service.ts`: `bulkUpdateCalendarDates({from,to}|{dates}, updates)` typed;
    `patchCalendarDateBell(date, id|null)`; `deleteCalendarBlock` returns `{deletedChildren}`;
  - new `services/shift-profile.service.ts` and `hooks/useShiftProfile.ts`, keyed
    `['shift-profile', schoolId, date, gradeLevel ?? 'all']`;
  - new `services/timetable.service.ts` + `hooks/useSchoolTimetable.ts`, an infinite query on
    `scope=school`, keyed `['timetable', schoolId, date, scope]`.

  Write invalidation map: a bell write invalidates bell-schedules + shift-profile + timetable;
  a calendar-date bell write invalidates calendar dates + shift-profile + timetable;
  a block write keeps the existing set and adds shift-profile.
- **Endpoints:**
  - bell-schedules (all);
  - class-periods;
  - calendar-dates PATCH and bulk-update;
  - calendar-blocks DELETE;
  - shift-profile;
  - `GET /academics/sections?view=timetable&scope=school`.
- **Server rules:** `SINGLE_HOLDER_CONTENDED` retried once (`retrySingleHolder`). The timetable
  re-fetches from page 1 after any edit (it resets the infinite query and never patches pages).
- **Depends:** A1, A2. **Tests:** MSW service tests (`*.msw.test.tsx`). **Risk:** medium.
- **Must not touch:** `home.service.ts` `teacher=me` call.
- **LOC:** +420.

#### SET-A4 Scheduling access hook
- **Scope:** `apps/shell/src/lib/scheduling/access.ts` `useSchedulingAccess(schoolId)`. It returns:
  - `canViewCalendar`, `canEditCalendar`;
  - `canCreateBell`, `canEditBell`, `canDeleteBell`;
  - `isLeader`: scheduling `view` beyond self, i.e. Principal, VP or TenantAdmin.

  It is built on `usePermission`/`can()`. No role-name checks, except the existing TenantAdmin
  bypass.
- **Depends:** none. **Tests:** `can()` matrix against the role defaults table (§2).
- **Risk:** low. **LOC:** +120.

#### SET-A5 Calendar marks (shared key)
- **Scope:**
  - `packages/ui/src/components/calendar/marks.ts`: `markOf(day)`, which resolves eventType and
    blockDescriptor to one mark by priority;
  - `LayerList` key at 11 px, with 10 px swatches;
  - new tokens `--cal-holiday`, `--cal-vacation`, `--cal-short` and `--cal-event` in
    `packages/theme`, light + dark;
  - `MiniMonth` renders marks and a `today` ring.

  Each day's accessible name says its mark ("Holiday, school closed: Dashain").
- **Decision O-3 (owner):** this changes calendar system §4.2 / K-11 (closed days were grey).
  Approve before merge; the doc is updated in the same PR.
- **Depends:** none. **Tests:** mark priority unit test; axe on MiniMonth; contrast test on the
  tokens (≥ 4.5:1 ink on fill).
- **Risk:** medium (every calendar picks it up). **Must not touch:** finance calendar colours.
- **LOC:** +260.

#### SET-A6 BellRibbon
- **Scope:** `packages/ui/src/components/scheduling/BellRibbon.tsx`, with two orientations:
  - horizontal (form editor, D3 summary);
  - vertical (D3 timeline, phone day).

  Modes:
  - **read:** blocks sized by minutes, breaks hatched, a `now` line, an optional overlap band;
  - **edit:** select a block, drag a boundary, ± 5 min stepper, presets, and a live fit check.

  Keyboard: arrows move the boundary, Enter selects. Every drag has a stepper equivalent.
- **Depends:** none (pure UI). **Tests:** component tests (fit check, keyboard), story.
- **Risk:** medium (interaction). **LOC:** +480.

#### SET-A7 MonthRibbon (term splitter)
- **Scope:** `packages/ui/src/components/scheduling/MonthRibbon.tsx`. It shows the 12 BS months,
  coloured by term, with draggable whole-month boundaries and term cards that count school days.
  BS↔AD conversion comes from `@aibrains/shared-types` (no second converter).
- **Depends:** A5 (colours). **Tests:** boundary maths, keyboard. **Risk:** low–medium.
- **LOC:** +300.

#### SET-A8 Pickers: grades, class periods
- **Scope:**
  - move `useSchoolEnabledGradeOptions` from `apps/academics` to `packages/api-client/school-reads`
    (one source, both apps);
  - `GradeChips` (multi-select from `enabledGradeLevels` only; the school's own labels, never
    relabelled);
  - `ClassPeriodPicker`, which lists ClassPeriods (filterable by `periodSet`) and sends
    `classPeriodId`.
- **Server rules:** `BELL_UNKNOWN_GRADE` can't happen from the picker. No free-text period names.
- **Depends:** A3. **Tests:** component tests; the academics app import moves with a re-export
  removed in the same commit. **Risk:** medium (cross-app move).
- **Must not touch:** grade label normalisation (school-first rule).
- **LOC:** +260 / −60.

#### SET-A9 DateRangeBellSheet
- **Scope:** `apps/shell/src/components/scheduling/DateRangeBellSheet.tsx`. It has a BS date-range
  picker (≤ 100 days, enforced) and a bell picker (active bells whose `effectiveOn` covers the
  range). It sends `POST /calendar-dates/bulk-update {from,to,updates:{bellScheduleId}}` and shows
  `{updated, skipped}` ("12 days set · 2 had no school day"). It also offers "Clear" (null).
- **Server rules:** an unknown or inactive bell gives 404 `BELL_SCHEDULE_NOT_FOUND`. The whole
  request is refused, so tell the user nothing changed.
- **Depends:** A3, A2. **Tests:** MSW (range cap, skipped copy, 404). **Risk:** low.
- **LOC:** +240.

#### SET-A10 Confirm tiers (P1)
- **Scope:** extend `page-kit/ConfirmSheet` with `tier`:
  - **tier 1:** no dialog; act, then `useHigToast` with `onUndo`, which runs the inverse write;
  - **tier 2:** the alert shows an impact list and an inline fix;
  - **tier 3:** type-to-confirm.

  Desktop shows a centred alert; phone shows a bottom sheet. Cancel is the default; Return never
  confirms a red action. Impact comes from data already loaded (no dry-run until B-6). The 30-day
  restore copy stays out until B-6.
- **Depends:** none. **Tests:** focus and keyboard tests per tier; axe. **Risk:** medium (shared).
- **LOC:** +280.

### Phase B — Screens

#### SET-B1 Setup hub + step bar
- **Scope:**
  - new route `/academics/setup` (shell router) → `pages/academics-setup/hub/`. Desktop: a
    top step bar shared by the four steps (`SetupSteps`). Phone: hub (board 1) with "Check School
    day" as the dock action;
  - status per step from existing reads: year exists and is current; every grade has ≥ 1
    classroom; the bell covers each grade on a regular weekday (shift-profile `gradeBells`); rooms
    exist;
  - sidebar Setup group → one "School setup" entry (`config/sidebar-modules.ts`); OverviewToday
    setup tiles link to the hub.
- **Endpoints:** academic-years current, school, sections count (existing), shift-profile (today).
- **Depends:** A3, A4. **Tests:** route inventory snapshot update, status unit tests, phone dock test.
- **Risk:** low. **Must not touch:** other module sidebars.
- **LOC:** +380.

#### SET-B2 School year page (D1, phone 3/3b)
- **Scope:** rebuild the year page's layout on the existing `year/*` data and write hooks (S5 code
  stays the engine):
  - a 12 mini-month grid (A5), 4 × 3 desktop, 2 columns on phone (3b);
  - a compact terms list with progress, "The year so far" (status steps) and the next closed day;
  - a School week card with the locked note ("Locked for 2083. Change it in 2084.");
  - a ⋯ menu: Edit year, Start next year, Close year…, gated by A4; Print and PDF are omitted
    until B-5.

  The old DesktopPlanner and PhonePlanner views are replaced; their tests are migrated.
- **Endpoints:**
  - academic-years (GET, PUT, status, set-current, rollover);
  - grading-periods;
  - calendar-dates GET (`bsMonth` per visible month, `limit` ≤ 400);
  - calendar-blocks GET;
  - calendar-dates/stats.
- **Server rules:** `NO_CURRENT_AY` → first-run (B3). Close year is tier 3 (type "2083").
  The week is locked while the year is open (D-7).
- **Depends:** A2–A5, A10. **Tests:** migrate the S5 tests; add mark-render tests; e2e smoke `@smoke`
  "year page renders months and terms".
- **Risk:** **high** (replaces a shipped page). It ships behind the existing route only after
  parity checks.
- **Must not touch:** `nextYear.ts` rollover payloads; `status.ts` single-holder retry.
- **LOC:** +900 / −700.

#### SET-B3 Start a school year (F1, phone 2)
- **Scope:** a guided form (GuidedFormLayout) with four steps:
  1. name and dates (BS);
  2. terms via MonthRibbon (A7);
  3. holidays from the archetype seed (`GET /holiday-seeds?archetype=&year=`), on and off per
     holiday, applied one `POST /calendar-blocks` each, exactly as `holidays.ts` does today;
  4. school week.

  The summary rail has a preview, checks and the Ed-Fi record (SchoolYear, Session, GradingPeriod,
  CalendarDate).
- **Server rules:** block ≤ 45 days; on `BLOCK_CONFLICTS_OPERATOR_DATES` list the dates and offer
  "Revert those dates". `appliedFallback: 'none'` → "No public-holiday list for this year". The UI
  never branches on country codes.
- **Safety:** the flow uses **only** the existing year-create path (the same calls `StartYear.tsx`
  makes). It adds **no** `generate-calendar` call.
- **Depends:** A7, A2, A3. **Tests:** captured-write tests per step (extend `planner-server.ts`
  fixture). **Risk:** medium. **LOC:** +700.

#### SET-B4 Grades and classes (D2, phone 5, F2)
- **Scope:**
  - new route `/academics/setup/classes` (redirect from `/setup/grades`, SET-C1);
  - grade cards grouped by stage, a **display-only** grouping from a client constant keyed by the
    school's grade codes, with an "Other" fallback;
  - shift icon from shift-profile `gradeBells` (no client resolution);
  - classroom bubbles from sections (existing list read, counted per grade);
  - "To check" (no class teacher, no classroom);
  - F2 edit grade:
    - name → PATCH grade-levels `gradeLevelLabels`;
    - shift → PATCH the target bell's `gradeLevels`;
    - "Add a classroom" → Classrooms new-classroom form with `?grade=&year=` prefill (B-1
      dropped).
- **Server rules:**
  - `BELL_GRADE_CONFLICT` → link to the conflicting bell;
  - `BELL_UNKNOWN_GRADE` (shouldn't occur) → plain copy;
  - reported-as level is read-only (archetype projection is server/report-time; no IEMIS words).
- **Ed-Fi:** grade codes are the school's own. They are never relabelled in UI or tests.
- **Depends:** A3, A4, A8, B1. **Tests:** grouping fallback, counts, captured writes; `@smoke`
  "classes page lists grades".
- **Risk:** medium. **Must not touch:** `grade-level-descriptor` alias normalisation.
- **LOC:** +750 / −250 (old `grades.tsx`).

#### SET-B5 School day (D3, phone 7)
- **Scope:**
  - new route `/academics/setup/day` (redirect from `/setup/periods`);
  - the vertical BellRibbon timeline of today's shifts from `GET /shift-profile?date=today`
    (`gradeBells` → columns), with a `now` line, the overlap band and a "Right now" card;
  - shift cards: bells that carry `gradeLevels`, plus the default bell, with a "Default" badge
    (exactly one);
  - Normal / Exam day / Half day segmented preview, using `dayType` `testing` / `half_day` bells.
- **Server rules:** show `source` ("Set for this date" vs "School default"). `bell: null` → the
  day's `classification` in words (weekend, holiday, vacation).
- **Depends:** A3, A6, B1. **Tests:** render from fixtures for regular, exam_day, holiday and
  graded days; `@smoke` "school day shows today's shifts".
- **Risk:** medium. **LOC:** +620 / −400 (old periods page views).

#### SET-B6 Shift / bell set form (F3, phone 8)
- **Scope:** a guided form for create and edit:
  - name (≤ 60, unique: Ed-Fi key);
  - grades (GradeChips, A8);
  - hours pickers **only when grades are set**;
  - "Make default" **hidden when grades are set**;
  - periods via BellRibbon edit mode (A6), each block bound to a ClassPeriod through
    ClassPeriodPicker (`classPeriodId`); `periodType` from the enum; mixed lengths allowed;
  - days.

  Keeping ClassPeriods in step with the blocks (client half of B-2): when a shift has its own
  periods, they are created or updated in `periodSet = <shift name>` **before** the bell save, and
  sent by id.

  The rail shows checks, changes and the Ed-Fi record (BellSchedule, ClassPeriod, GradeLevel). A
  grade moving between shifts warns with the count of affected classrooms (from sections).
- **Endpoints:**
  - POST/PATCH bell-schedules;
  - `POST /preset` (academic/exam_day starters);
  - `POST /{id}/set-default`;
  - class-periods CRUD.
- **Server rules:**
  - `BELL_DEFAULT_HAS_GRADES`, `BELL_HOURS_INVALID`;
  - plain school-hours 400 (ungraded) shown as is;
  - overlap 409, plus a matching client-side check;
  - `BELL_PERIOD_DUPLICATE_CLASS_PERIOD` / `BELL_PERIOD_UNKNOWN_CLASS_PERIOD`;
  - `BELL_GRADE_CONFLICT` (link);
  - default contention retried once;
  - a future `effectiveDate` is labelled "Starts on …".
- **Ed-Fi:** bell and class-period names are keys (≤ 60, stable). Renaming a period that sections
  meet in shows a tier-2 confirm; "Period N" numbering is never the key.
- **Depends:** A1–A3, A6, A8, A10. **Tests:** captured writes in order (periods then bell); a test
  for each error mapping. **Risk:** **high** (most rules).
- **LOC:** +1,100.

#### SET-B7 Special days: bell on dates
- **Scope:** D3's "Special days" rows (Exam day, Half day):
  - "Use on dates…" opens DateRangeBellSheet (A9);
  - calendar cells and the year page mark pinned days (`shift-profile.bell.source ===
    'calendar_date'`; on month views from the calendar-dates list's `bellScheduleId`);
  - delete-bell handling:
    - `BELL_SCHEDULE_IN_USE reason:'default'` → "Make another bell the default first";
    - `reason:'calendar_dates'` → tier-2 confirm offering "Clear it from those dates"
      (bulk-update `bellScheduleId: null`), then retry the delete.
- **Depends:** A9, B5. **Tests:** MSW for clear-then-delete. **Risk:** low.
- **LOC:** +280.

#### SET-B8 Holiday block delete copy (#1650)
- **Scope:** HolidayPanel and the year page delete become tier 2. The copy:

  > "These N days go back to normal school days. Any bell set for those dates and any changes
  > made to single days inside it are removed. A public holiday it replaced does not come back."

  Then show `{deletedChildren}` ("9 days restored").
- **Depends:** A10, A3. **Tests:** copy + response tests. **Risk:** low. **LOC:** +90.

#### SET-B9 Rooms (D4, D4b, phone 9)
- **Scope:**
  - room cards grouped by building and floor (`Location` fields), each with a type icon tile;
  - Morning/Day chips: the class using the room per shift, from sections' `locationId` + each
    section's grade → `gradeBells`;
  - "Free in the morning / day" filter;
  - inspector edit (type, seats stepper, building, floor);
  - suggestion "Class X has no room";
  - delete as tier 2 with "Move to" (PATCH the sections' `locationId`, then DELETE the location).

  Departments leave Rooms (D-4: People › Staff setup link only).
- **Endpoints:** `/schools/{id}/locations` CRUD; sections list (existing); PATCH section
  `locationId`; shift-profile.
- **Open check (V-1):** whether `DELETE /locations/{id}` refuses when sections still reference
  it. **Verify in code before building;** if it doesn't refuse, the client move-first step is
  mandatory.
- **Depends:** A3, A10, B1. **Tests:** grouping, the free filter, captured move-then-delete.
- **Risk:** medium. **LOC:** +700 / −200.

#### SET-B10 Day views: teacher day, student/parent Today (C1)
- **Scope:**
  - teacher day = `timetable teacher=me` + `shift-profile` for the teacher's grades: periods with
    room, a `now` ring, the free period, attendance taken;
  - student/parent Today on phone = `shift-profile?gradeLevel=<student's grade>`;
    "Results in N days" only when the server gives a date (no fake figures).
- **Server rules:** students get 403 `TIMETABLE_STAFF_ONLY` on the timetable, so the student view
  uses shift-profile only. `coverUnavailable` → "Cover unavailable", never "none".
- **Depends:** A3, A6, B5. **Tests:** fixtures per role; `@smoke` "teacher day renders".
- **Risk:** medium. **LOC:** +600.

#### SET-B11 Whole-school timetable + teacher load
- **Scope:**
  - a leaders-only view (A4 `isLeader`; the entry is hidden otherwise);
  - `scope=school` infinite query (limit 200), grouped by period `order`, showing cover;
  - a teacher-load panel from server `teacherLoad` (covering counted once). The client-side
    `classroom-rules.ts` load stays for the classroom form only.
- **Safety:** after **any** write anywhere in setup, reset to page 1 (offset cursor).
- **Server rules:** `TIMETABLE_SCOPE` (403) → hide the view and log.
- **Depends:** A3, A4, B5. **Tests:** paging, reset-on-write, role hiding. **Risk:** medium.
- **LOC:** +520.

#### SET-B12 One calendar, every role (C1)
- **Scope:**
  - the `/calendar` route gains Scope (Day, Week, Month, Term, Year) × Lens (Me, My classes,
    Whole school) on the existing CalendarShell/kit;
  - role presets: teacher Day, principal Week, office Month, coordinator Term, student/parent
    Today;
  - sources: calendar dates, shift-profile, timetable, exams, staff days and **finance due dates
    only if a finance read already exists** (V-2: verify; otherwise leave it out, no fake dots).

  Each view ends in its one action (Take attendance, Move test, …) only where the write exists.
- **Depends:** A5, B10, B11. **Tests:** preset by role, scope switch persistence, axe.
- **Risk:** **high** (shared route, every role). It ships in slices: B12a scope switch + presets,
  B12b principal week, B12c coordinator term.
- **LOC:** +1,200.

### Phase C — Redirects, removals, hardening

#### SET-C1 Redirects and removals
- **Scope:**
  - `legacy-redirects.ts`: `/academics/setup/grades` → `/academics/setup/classes`,
    `/academics/setup/periods` → `/academics/setup/day` (D-2);
  - delete the orphaned old views (0-caller grep in the commit);
  - Departments card removed from Rooms;
  - update the route-inventory and link-audit snapshots.
- **Depends:** B2, B4, B5, B9. **Tests:** link-audit, route inventory. **Risk:** low.
- **LOC:** +40 / −900.

#### SET-C2 E2E and smoke on internal-dev
- **Scope:**
  - Playwright specs with `page.route` mocks per the agent-e2e guide, at most 5 `@smoke` for the
    area;
  - captured-write specs for the bell form, bell-on-dates, rooms move-then-delete and block delete;
  - a signed-in checklist for the owner on the **internal-dev** tenant only, on a throwaway draft
    year: create a shift, pin an exam day to a range, clear it, delete a holiday block, and stop
    before year status changes or rollover.
- **Depends:** all. **Risk:** low. **LOC:** +600 (tests).

---

## 5. Sequencing and dependencies

```mermaid
flowchart LR
  O1["O-1 publish shared-types 0.115.0"] --> A1b["A1b swap types"]
  A1["A1 mirror types"] --> A3
  A2["A2 error map"] --> A3["A3 API client"]
  A3 --> A8["A8 pickers"]
  A3 --> A9["A9 date-range bell"]
  A4["A4 access"] --> B1
  A5["A5 marks"] --> A7["A7 month ribbon"]
  A6["A6 bell ribbon"]
  A10["A10 confirm tiers"]
  A3 --> B1["B1 hub"]
  B1 --> B2["B2 year"] & B4["B4 classes"] & B5["B5 day"] & B9["B9 rooms"]
  A7 --> B3["B3 start year"]
  A5 --> B2
  A6 --> B5 --> B6["B6 shift form"]
  A8 --> B4 & B6
  A9 --> B7["B7 special days"]
  B5 --> B7
  A10 --> B8["B8 block delete"] & B9 & B2
  B5 --> B10["B10 day views"] --> B12["B12 calendar"]
  B5 --> B11["B11 school timetable"] --> B12
  B2 & B4 & B5 & B9 --> C1["C1 redirects"] --> C2["C2 e2e"]
```

**Waves (each wave's units can run in parallel):**

| Wave | Units | Gate |
| --- | --- | --- |
| W0 | O-1, O-2, O-3 (owner) | none |
| W1 | A1, A2, A4, A5, A6, A10 | none (pure foundations) |
| W2 | A3, A7 | A1, A2 / A5 |
| W3 | A8, A9, B1, B8 | A3 (+A4 for B1, A10 for B8) |
| W4 | B2, B3, B4, B5, B9 | B1 |
| W5 | B6, B7, B10, B11 | B5 |
| W6 | B12 (a→b→c), A1b | B10, B11 / O-1 |
| W7 | C1, C2 | all screens |

### File ownership (no two parallel agents touch the same files)

| Unit | Owns | Shared files it may edit (one owner per wave) |
| --- | --- | --- |
| A1 | `packages/types/src/scheduling.ts` | — |
| A2 | `packages/api-client/src/errors.ts`, `apps/shell/src/lib/scheduling/errors.ts` | `apps/shell/src/locales/*/scheduling.json` (**A2 owns in W1**) |
| A4 | `apps/shell/src/lib/scheduling/access.ts` | — |
| A5 | `packages/ui/src/components/calendar/{marks.ts,MiniMonth.tsx,LayerList.tsx}`, `packages/theme` tokens | `docs/design/edforge-calendar-system.md` §4.2 |
| A6 / A7 | `packages/ui/src/components/scheduling/{BellRibbon,MonthRibbon}.tsx` | `packages/ui/src/index.ts` (**A6 owns in W1, A7 in W2**) |
| A10 | `packages/ui/src/components/page-kit/ConfirmSheet.tsx` | — |
| A3 | `apps/shell/src/services/{bell-schedule,calendar,shift-profile,timetable}.service.ts`, `hooks/{useBellSchedules,useShiftProfile,useSchoolTimetable}.ts` | — |
| A8 | `packages/api-client/src/school-reads/*`, `apps/academics/src/hooks/useGradeOptions.ts`, pickers | — |
| B1 | `pages/academics-setup/hub/*`, `components/scheduling/SetupSteps.tsx` | `apps/shell/src/router.tsx`, `config/sidebar-modules.ts` (**B1 only**; later units add routes in their own commit, serially) |
| B2/B3 | `pages/academics-setup/year/*` | — (B3 after B2, same folder, serial) |
| B4 | `pages/academics-setup/classes/*` | — |
| B5/B6/B7 | `pages/academics-setup/day/*` | serial in that order |
| B9 | `pages/academics-setup/rooms/*` | — |
| B10–B12 | `apps/shell/src/pages/calendar/*`, `lib/calendar/*`, `pages/home` day card | serial |
| C1 | `router/legacy-redirects.ts`, old `pages/academics/{grades,rooms}.tsx`, old periods views | — |

Router edits are serialised: B1 adds `/setup` + `/setup/classes` + `/setup/day` placeholders once,
and later units only fill their page folders.

---

## 6. Safety rails (non-negotiable)

1. **Never call `generate-calendar` from a routine flow.**
   - `merge` regenerates every SYSTEM row in its window and `replace` wipes the year.
   - The existing `generateCalendar` export has no caller and stays uncalled.
   - Any future use needs an explicit tier-3 confirm and an explicit date window. A lint test
     (`git grep` in CI's link-audit spec) fails if a new caller appears outside an allow-list file.
2. **Block delete warning (#1650)**, verbatim in SET-B8:
   - dates return to normal school days;
   - date-level bells and per-day edits inside the block are removed;
   - a replaced public holiday is not restored.
3. **Timetable re-fetches from page 1 after any edit.** `nextCursor` is an offset; never merge or
   patch pages.
4. **Never write to the pilot tenant or production data.**
   - Signed-in checks run on the **internal-dev** test tenant only, on a throwaway draft year, and
     stop before year status or rollover.
   - E2E runs against mocks (`page.route`), never a live tenant.
5. **No fake figures.** A number the server can't give is left out (finance due dates, results
   date, restore window).
6. **No country branching.** Holiday seeds come by archetype; regional rules stay server-side.
7. **Ed-Fi names are keys:**
   - bell-set and class-period names ≤ 60, unique, stable;
   - a rename that affects sections is a tier-2 confirm;
   - grade codes are the school's own.

---

## 7. Owner steps and decisions (blocking)

| # | Step | Blocks |
| --- | --- | --- |
| **O-1** | Bump `@aibrains/shared-types` to **0.115.0** on backend `main` and `npm publish`. It carries the #1638 shapes: bell `gradeLevels`, bulk-update `from`/`to`, timetable `teacherLoad`/`nextCursor`, shift-profile `gradeBells`. | A1b only; everything else proceeds on the mirror types |
| **O-2** | Re-run `npm run smoke:scheduling-calendar` on the dev tenant against `5f844aaa`/`0ad00059`, restore the 5 test-school dates the earlier run removed, and get the timetable section (A3 of that suite) to run. | B5, B6, B7, B11 merge (their live checks rely on it) |
| **O-3** | Approve the calendar colour change: holiday coral, vacation sky, short-day amber, event green. It amends calendar system §4.2 / K-11. | A5 merge |
| **O-4** | Confirm the stage grouping labels for Grades and classes (Early years, Primary, Lower secondary, Secondary, Higher secondary) as display-only. | B4 |
| **O-5** | Confirm: Print/PDF stay out of the ⋯ menu until B-5, and the 30-day restore copy stays out until B-6. | B2, A10 |
| **O-6** | Backend asks still open: B-2 (server keeps ClassPeriods in step), B-3 (hours from shifts), B-4 (session per term), B-5 (calendar PDF), B-6 (dryRun + restore list), V-1 (location delete refusal). None blocks this sprint. | — |

**Fit with V1 close-out (#780 / epic #783):**
- The epic's integration branch `feat/780-v1-ui-closeout` is already merged (PR #976), and S5 is
  closed.
- This sprint is a follow-on epic on its own integration branch, **`feat/academics-setup`**
  (neutral name), with one draft PR to `main`. It uses the same conventions as #783: one commit per
  unit, subject `type(scope): summary (SET-B5, #issue)`, push every 3 units, tag `academics-setup-wN`
  per wave, merge `origin/main` only at wave boundaries.
- It overlaps two still-open #783 sprints:
  - **S4 request budget (#788)**: SET units must not raise any route's budget;
  - **S8 lists (#792)**: rooms and classes use the list kit where it applies.

  Coordinate by landing SET after the current S3/S4 commits, or rebasing at a wave boundary. Never
  mid-wave.

---

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| B2 replaces the shipped S5 planner view | Keep the S5 hooks; migrate its tests first; land behind the same route only when parity tests pass |
| Type drift until O-1 | Mirror types with a parity test; the A1b swap is one mechanical commit |
| `errorCode` misuse | A2 allow-list, plus a unit test that an HTTP-name `errorCode` maps to `null` |
| Grade-conflict check not transactional (server) | Client re-reads bells after save and shows a conflict if two bells claim a grade |
| Shared calendar route (B12) affects every role | Three slices; presets behind role checks; request budget enforced |
| Interaction-heavy ribbons | Stepper and keyboard equivalents; component tests; no drag-only path |

---

## 9. Gates and how each is verified (Actions may be blocked by billing)

GitHub Actions has refused jobs since about 9 December (billing). A red X with no steps means the job
**did not run**, not that it failed. Per gate:

| Gate | Normal path | While Actions is blocked |
| --- | --- | --- |
| Typecheck, lint, vitest | `fe-pr-full-suite` Cloud Build on the PR (≈ 12 min) | Cloud Build still runs. Agents also run the **touched packages only** in a cloud sandbox: `pnpm turbo typecheck --filter <pkg>`, `pnpm vitest run <paths>`. Never on the 8 GB workstation |
| E2E smoke | Cloud Build e2e step | Same Cloud Build; otherwise a cloud sandbox with `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium` |
| Vercel preview | Vercel on the draft PR | Unaffected by Actions |
| Signed-in checks | Owner, internal-dev tenant | Same |
| Backend scheduling smoke (O-2) | Owner / Deployer session | Same |

The PR description records which gates ran, where, and their result; a skipped gate is stated as
skipped.

---

## 10. Out of scope

- Per-period attendance (B8 on the backend): `attendanceTaken` is per section per day.
- Ed-Fi export UI (no endpoint).
- Calendar PDF and the restore list, until B-5 and B-6.
- Sessions UI (D-5).
- Any backend change; every backend need is listed in §7 O-6.
