# School calendar, school year and periods: execution plan

Revision 2 · 1 Dec 2026 (16 Mangsir 2083) · Owner: Shoaib Rain · Tracking issue: #717

Revision 2 takes in an independent review of revision 1. §9 lists every finding and what changed.

This plan builds on [edforge-calendar-system.md](edforge-calendar-system.md), merged in #728, which defines how each calendar view looks. This plan decides:

- **where** the calendar, the school year, terms and periods live in the app;
- **what the calendar must do**, to the standard of a first-class calendar product;
- **what the backend must change first**;
- **the ordered tasks** for each lane, with files, dependencies and done-when checks.

**Evidence and notation**

- Frontend at `main` @ `d44e4630`; backend at `/Users/shoaibrain/edforge`. Both read file by file, and the facts spot-checked by the reviewer.
- Frontend path prefixes: `S/` = `apps/shell/src/`, `A/` = `apps/academics/src/`, `P/` = `apps/people/src/`, `F/` = `apps/finance/src/`.
- Backend path prefixes: `ID/` = `server/application/microservices/identity/src/`, `AC/` = `…/academics/src/`, `FI/` = `…/finance/src/`, `ST/` = `packages/shared-types/src/`.

**New design boards:** N1–N7, in [`mobile-prototypes/calendar/`](mobile-prototypes/calendar/README.md#round-2-the-calendar-app-school-year-and-periods) and on the canvas *EdForge Calendar, Events and Schedules*.

**What this replaces in the calendar spec:**

- The "where it lives" column for C1–C3 and C11.
- Its §6 build plan: CAL-0 becomes CK, and CAL-A1 becomes CA plus SY.
- CAL-A2 and CAL-B1–B4 stay, with CAL-0's timetable building blocks kept in CK-08.

---

## 0. Decisions

1. **The calendar becomes its own place.**
   - `/calendar` is a shell route that every module uses.
   - Layers: school events and closures, terms and exam weeks, exams, fee due dates, staff leave, "my timetable".
   - Today, Academics, People and Finance link into it. Settings stops hosting it.
2. **School year, and Periods and bells, move to Academics › Setup.**
   - The pages are `/academics/setup/year` and `/academics/setup/periods`.
   - Both stay shell pages, following the existing `/academics/setup/grades|rooms` precedent (`S/router.tsx:790-794`; `S/config/sidebar-modules.ts:486-508`).
3. **Settings keeps only policy.**
   - Workspace: calendar system, time zone and week start.
   - School profile, attendance policy and branding.
4. **One days ledger, one event model.**
   - The academics `school-calendar` resolver (ADR-04) already turns the school week, the year and the per-day rows into school days. It becomes **the** ledger and gains fields (EV-04). Nothing builds a second one.
   - A new `SchoolEvent` entity gives events stable ids.
   - `CalendarDate` rows become a **rebuildable projection with one writer**, so attendance keeps reading what it reads today (§5).
5. **Permissions come before everything else (BE-PERM-0).**
   - The server has no `calendar:edit`.
   - Calendar-date reads need `scheduling:view`, which accountants don't hold and parents hold too broadly.
   - The frontend role map disagrees with the server. These are fixed before M1.
6. **The Falgun date doesn't wait for the event model.** Schools plan next year in Falgun–Chaitra; BS 2084 starts on 15 Apr 2027. Ready by **1 Falgun 2083 (14 Feb 2027)**:
   - the 2084 holiday set;
   - "Plan next year" (year, terms, bells, school week);
   - holiday import through the existing write paths, once fixed (CF-01, CF-02, CF-06).

   The event model, migration and calendar editing follow in M3. Until the new planner can plan 2084, the old planner stays reachable behind a flag.
7. **Read first, then write on the new model.** Calendar views ship read-only on today's data through an adapter. Individual event editing waits for v2.

   There is one exception: the year planner's bulk holiday import (SY-04) uses the existing generate and block writes for 2084, because that is the only way to meet M2.
8. **Scope follows the date.**
   - Until M3, Week and Day show an all-day lane plus a list of timed items.
   - The clock time grid and drag-to-move (N2 is the target design) come in M4. This stays consistent with the merged spec, which put whole-day school events first.

---

## 1. How a school year runs

The year below is a typical PABSON school's; schools vary, and the planner must allow for that.

- Public holidays come from the PABSON 2083 seed (`ST/locale/holiday-seeds/pabson-npl-2083.json`).
- Anything marked *(confirm)* needs PABSON or pilot confirmation before it becomes a default.
- The real 2083 figures are computed from the repo's BS converter and that seed: **274 school days** (Sun–Fri, less seed closures). The months range from **12 school days** (Kartik: Dashain, Tihar, Chhath) to **28** (Ashadh, which has 32 days).

### 1.1 The year

| BS month (AD) | School days | What happens | Who acts | Where in EdForge |
| --- | --- | --- | --- | --- |
| Baisakh (Apr–May) | 25 | New session: admissions close, classes formed, books, first month's and annual fees billed. Jud-Sital, Buddha Jayanti | Admin, principal, accountant | School year (open the year), Students, Finance › Bill students |
| Jestha (May–Jun) | 25 | Teaching; first unit test *(confirm)*. Gantantra Diwas | Teachers | Calendar, Exams |
| Ashadh (Jun–Jul) | 28 | First term exam *(confirm)*. 32-day month | Principal, teachers | Exams, Calendar |
| Shrawan (Jul–Aug) | 18 | Summer vacation (1–10 Shrawan in the seed; a school decision); first-term results; parent meetings | Principal | Calendar (closure), Exams › publish |
| Bhadra (Aug–Sep) | 24 | Raksha Bandhan, Teej, Chaudachan; second unit test *(confirm)* | Teachers | Calendar |
| Ashwin (Sep–Oct) | 24 | Second term exam before Dashain *(confirm)*; Constitution Day; Jitiya; Ghatasthapana | Principal | Exams, Calendar |
| Kartik (Oct–Nov) | 12 | Dashain, Tihar, Chhath; results | Principal | Calendar, Exams |
| Mangsir (Nov–Dec) | 25 | Teaching; unit test 3; sports week; Bibah Panchami | Teachers | Calendar |
| Poush (Dec–Jan) | 25 | New Year (AD); in the Terai, cold-wave closures ordered by local administration *(confirm)* | Principal | Calendar (unplanned closure) |
| Magh (Jan–Feb) | 21 | Winter vacation (1–5 Magh; a school decision); third term exam | Principal | Calendar, Exams |
| Falgun (Feb–Mar) | 25 | Democracy Day, Maha Shivaratri; Grade 10 pre-board; **next year's planning begins** | Admin, principal | School year › Plan next year |
| Chaitra (Mar–Apr) | 22 | Final exams; SEE for Grade 10; Holi; results, promotion, close the year | Principal, admin | Exams, School year › Close the year |

### 1.2 Week, day and month

- **The week.** Sunday to Friday; Saturday is the day off. Friday often runs the shorter "Fri" period set (`ST/archetype/bell-schedule-presets.ts:85-120`). Lower grades may run a different set.
- **The day.** About 10:00 to 4:00: seven 45-minute periods, plus recess and lunch.
- **Attendance.** Taken early in the day. There is no cut-off setting.
- **Billing.** Tuition is billed per BS month (`F/lib/finance/calendar.ts:69-77`).
- **Due dates.** Set per bill run, relative to the day of the run, not to the month billed (`F/lib/finance/bill.ts:180-187`). There are no late fees.

### 1.3 Unplanned days

- **Closures.** Strikes, cold waves, floods and elections close a school for a day, sometimes only for some grades (a cold wave that closes the lower grades). Attendance must stop for those grades and parents must be told.
- **Make-up days.** A school may add a Saturday to make up lost days. The `make_up_day` type exists, but nothing uses it.
- **Several schools at once.** An umbrella body or an organization with many schools often closes, or applies holidays to, several schools together.

### 1.4 Who asks the calendar what

| Person | Asks |
| --- | --- |
| Principal | Is the year planned? How many school days are left? What happens this week? Close tomorrow (all grades, or some) |
| Org admin | Do all my schools share the same holidays? Is 2084 planned everywhere? Close every school in the district tomorrow |
| Teacher | My periods today; exam dates; events that shorten a day |
| Accountant | Which due dates fall this month? Does a holiday land on a due date? |
| Parent | Holidays, exams, early finishes, meetings, my child's fee due dates |

---

## 2. What the app does today (evidence)

### 2.1 Where things live

**The year, terms, holidays and periods.** All on one Settings page, `/settings/school/year?step=dates|terms|holidays|day`.

- Size: about 2,930 lines (`S/pages/settings/school/year/**`), plus about 3,080 lines of components, tests included.
- Squeezed:
  - A 256 px step rail inside a `max-w-6xl` Settings frame leaves about 450 px for the month grid at 1024, and about 370 px on a tablet (`SchoolYearSetup.tsx:130-131`).
  - Its 720 px breakpoint fights the shell's 767 px.
- Overloaded: the Holidays step stacks seven sections, uses three holiday models and has three "add" buttons (`HolidaysStep.tsx:202-548`).

**The school day.** Days, hours and period length sit in Settings › School profile › About (`ConfigurationTab.tsx:257-320`).

- Bells and periods sit in the year page's step 4, away from the hours.
- The generate panel seeds its own school days from locale defaults (`HolidaysStep.tsx:53-57`).

**`/academics/calendar`.** In the academics remote (`A/routes/calendar/index.tsx`, 564 lines), it shows year cards only.

- It is in no nav and has no permission checks.
- Its "Complete" skips promotion (`:64-72`, `:165-188`).
- Its only inbound link, "Mark a day closed", lands on a page that can't close a day (`A/components/school/attendance/AttendanceTab.tsx:210-214`).

**Upcoming events.** Nowhere: Today, the portals, People and Finance don't show them.

- The "set up academic year" link on the attendance card goes to `/settings/organization` (`S/components/home/AttendanceBySectionCard.tsx:159-164`).

**Names.** "Calendar & terms", "School year", "Academic Calendar", "Configure academic calendar" and "academic-setup" all name one feature.

### 2.2 Permissions, as they really are

**Frontend role map** (`packages/abac/src/permissions.ts`):

- The VicePrincipal holds `calendar` view and edit (`:218`) and `scheduling` view and edit, but no `settings:school`. So the VP can't open the year page.
- Inside the page, the year buttons are ungated (`YearDatesStep.tsx:151-175`) and blocks have no gate at all (`BlocksPanel.tsx:203-209`).
- Rebuild, About and Activate are hard-coded to TenantAdmin.

**Server** (`ID/common/constants/permission-registry.ts:82`; `ID/common/entities/role-assignment.entity.ts:234-370`):

- `calendar` has **only `view`**: there is no `calendar:edit`. The VP has `calendar:view` and `scheduling:view,edit`, without create or delete.
- Calendar-date reads require `scheduling:view` (`ID/schools/calendar-date.controller.ts:54`):
  - **Accountants and Nurses lack it**, so they can't read the calendar.
  - **Parents and Students hold it**, and it opens sections, rosters and classwork too.
- Blocks are **TenantAdmin only** (`ID/calendar-blocks/calendar-block.controller.ts:53,90,105`), so a principal can't add Dashain as a block.

### 2.3 Backend facts that shape the plan

**Storage**

- One `CalendarDate` row per school per day, holding `calendarEvents[]`. **Events have no id** (`ST/schemas/identity/calendar-date.schema.ts:123-140`).
- `PATCH /calendar-dates/:date` replaces the whole array unconditionally, so concurrent edits lose updates. There is no DELETE (`ID/schools/calendar-date.service.ts:313-389`).

**Four ways to store a closure, none synced:**

- generate `breaks[]`;
- `CalendarBlock`, a parent row plus child rows:
  - written in transactions capped at **100 operations**, so blocks top out at 45 days;
  - no single principal can both delete and run transactions;
  - blocks can't overlap each other, exam windows or any row an operator has touched (`calendar-block.service.ts:85, 192-206, 268-290`);
- term exam windows copied onto each day;
- a `Holiday` entity that never touches the day rows (`academic-years.service.ts:1062-1156`). It is keyed by date, so a second holiday on the same date overwrites the first.

**Weekend bugs**

- Generate defaults to a **Monday–Friday** week and ignores the school's configured days (`calendar-date.schema.ts:327-375`).
- Blocks and exam sync hard-code **Saturday and Sunday** as the weekend (`calendar-date.entity.ts:246-250`; `calendar-block.service.ts:237-266`; `academic-years.service.ts:1478`).

**Exam windows**

- The term update only ever *sets* exam dates (`academic-years.service.ts:964-981`; the comment at `:937-945` promises a clear that doesn't exist).
- The overlap warning checks only `eventType==='holiday'` (`:1315-1364`).
- The Exam entity's own dates aren't checked against its term (`AC/exams/exams.service.ts:66-118`).

**Reading calendar dates**

- `GET /calendar-dates` reads the whole year, then cuts to `limit` in memory (`calendar-date.service.ts:296-301`).
  - It has no cursor, and its `month` parameter is an AD month.
  - The portal sends `month=YYYY-MM`, the server reads the year as the month, and **parents never see holiday marks** (`S/hooks/usePortalCalendarDates.ts:45`; `calendar-date.service.ts:290-294`).

**The ledger that already exists**

- `GET /academics/attendance/school-calendar` (ADR-04; `AC/common/services/school-calendar.service.ts`; `ST/schemas/academics/school-calendar.schema.ts`) resolves instructional days and BS months from the year, the day rows and the school week.
- Attendance and the monthly report use it.
- Attendance **allows** a day when its row is missing or identity is down, and caches each day for 5 minutes (`AC/attendance/attendance.service.ts:127, 2223-2263`).

**Year lifecycle**

- Statuses: `planning | active | completed | archived`.
- The transition table is never enforced (`ST/validators/academic-year.ts:31-36`; `academic-years.service.ts:422-454`).
- There is no rollover endpoint.

**Holiday seeds**

- Only `PABSON:NPL:2083` exists (`ST/locale/holiday-seeds/index.ts:74-76`).
- It was generated from **one pilot school's fixture**. That school's own summer and winter vacations are marked `school_decision`.
- A second static list disagrees with it on Dashain, Tihar and Buddha Jayanti (`ID/data/holidays/np-2026-2027.json`).

**What doesn't exist yet**

- No recurrence, notifications, ICS or organization-wide calendar.
- No EventBridge events: the publishers exist with no callers (`ID/common/services/identity-events.service.ts:680-731`).
- Delivery channels are SES for Cognito invites only. Staff email and SMS are recorded as `not_sent`.

**Finance**

- The invoice list ignores its declared `dueDateFrom`/`dueDateTo` (`FI/invoices/invoices.controller.ts:221-322`). So the Overview drains every open invoice to find due dates (`packages/finance-services/src/hooks/useFinanceYear.ts:53-69`).
- There are no late fees and no reminders.

**People**

- Leave `totalDays` counts calendar days (`ID/common/entities/leave.entity.ts:230-250`).
- The frontend's working-days count ignores holidays (`P/lib/people/leave.ts:98-111`).
- Staff attendance can be marked on holidays (`ID/staff-attendance/staff-attendance.service.ts:83-100`).

### 2.4 Frontend debt the move must clear

- **Caches:**
  - The same data sits under different query keys per app: calendar dates, years, grading periods, configuration (`S/hooks/useCalendar.ts:52-60` vs `A/hooks/useSchool.ts:29-39`).
  - So an edit in one app never refreshes another, even through one `QueryClient`.
- **Duplicates:**
  - Month helpers exist four times, plus inline in the portals.
  - BS month names are spelled two ways.
  - School-days defaults follow four rules.
- **Dead code:**
  - FullCalendar (5 packages) and `fullcalendar-theme.css` (832 lines);
  - `WeekTimetable` and `AcademicCalendarBar`;
  - six unused calendar hooks;
  - a stale `calendar-blocks.spec.ts`.
- **Broken UI:**
  - Untranslated: `DateEditPanel`, `BlocksPanel`, `BlockDrawer`.
  - New academic years are auto-named from **AD** years even for BS schools (`YearModals.tsx:58-63`).
  - Four hand-built `fixed inset-0` dialogs have no dialog semantics.

---

## 3. Where things live after the change

```mermaid
flowchart LR
  T["Today"] -->|this week| CAL["/calendar · the school calendar"]
  ACA["Academics"] -->|Calendar| CAL
  ACA --> SY["Academics › Setup › School year<br/>/academics/setup/year"]
  ACA --> PD["Academics › Setup › Periods and bells<br/>/academics/setup/periods"]
  ACA --> TT["Academics › Timetable (CAL-B3)"]
  PPL["People › Leave"] -->|on the calendar| CAL
  FIN["Finance › Overview"] -->|due dates| CAL
  SET["Settings"] --> WS["Workspace: calendar system,<br/>time zone, week start"]
  SET --> PRO["School profile, attendance policy, branding"]
  POR["Parent and student portal"] --> PCAL["Portal calendar<br/>(same kit, audience-filtered)"]
  SY -->|terms, exam weeks, closures| CAL
  PD -->|period sets| TT
```

### 3.1 Calendar · `/calendar`

**Ownership and entry points**

- A shell route owned by Lane A, with module context `calendar`, added to `detectModuleFromPath` (`S/config/sidebar-modules.ts:820-829`).
- On desktop, a top-level module in the sidebar.
- On phones there is no new tab. It opens from:
  - Today's "This week" row;
  - the Academics section sheet;
  - People › Leave;
  - Finance › Overview;
  - the account sheet.

  It opens as a **pushed** screen with the tab bar (implementation plan §1.3).
- **Parents and students who open `/calendar` are sent to the portal calendar.**

**Views**

- Day, Week, Month, Year, Schedule.
- Defaults: phone → Schedule, desktop → Month, teachers → Week.

**Layers**

| Layer | Source | Who sees it |
| --- | --- | --- |
| School events and closures | v1: day rows; v2: `SchoolEvent` | `calendar:view` (after BE-PERM-0) |
| Terms and exam weeks | Grading periods | Staff |
| Exams | Academics exams | `exams:view` |
| Fee due dates | FN-01 due summary | Finance staff; families see only their own |
| Staff leave | School leave read | Leads |
| My timetable | Section meetings (CAL-B1) | Teachers |
| Other schools | Organization overlay | TenantAdmin (M4) |

**Editing.** Requires `calendar:edit` (BE-PERM-0). Who holds it is decided by C-D6.

**URL.** `?school=<id>&view=month&date=2083-08-16&layers=events,terms,exams&event=<id>`.

- A shared link opens the named school, if the viewer can see it.
- Every state survives Back.

### 3.2 School year · `/academics/setup/year`

- **Ownership:** a shell page, Lane A.
- **Nav:** "School year" under Academics › Setup, **shown to people who can change it** (`scheduling:edit`). Others reach the read-only year through the calendar. One name everywhere.
- **What it holds:**
  - the years;
  - terms (with exam weeks, marks due and report-card dates);
  - holiday sets (import, preview, re-import showing what changed);
  - the school week (moved from About);
  - opening the year (the activation checklist);
  - closing the year (results, promotion, close);
  - planning next year.
- **What it doesn't hold:** day-by-day editing happens in the calendar.
- **Page kind:** pushed. Its editors (term, holiday set, school week) are focused sheets on phones and an inspector panel on desktop.

### 3.3 Periods and bells · `/academics/setup/periods`

- **Ownership and nav:** a shell page, Lane A, called "Periods and bells" and shown to `scheduling:edit`.
- **What it holds:** period sets (Lower, Upper, Fri, exam day), each with days, grades, periods and breaks. School hours are derived from the sets.
- **What it replaces:**
  - the year page's "A school day" step;
  - the hours and period length in About.
- **Timetables stay in the academics remote** (Lane B, CAL-B1–B4) and read these sets.

### 3.4 Settings after the move

- **Settings › This school** keeps School profile (identity), Attendance policy and Branding.
- **"Calendar & terms"** leaves once its redirects are live (ST-01).
- **Preferences** gains:
  - "AD date beside BS";
  - "Start the calendar in";
  - "Show Saturdays".

### 3.5 Old URLs

All redirects sit behind the `calendarHomes` flag (FL-01) and switch on only after SY-07 works.

| From | To |
| --- | --- |
| `/settings/school/year?step=dates\|terms\|holidays` | `/academics/setup/year` (`panel=terms`, `panel=holidays`) |
| `/settings/school/year?step=day` | `/academics/setup/periods` |
| `/settings/organization/schools/$id?tab=academic-setup` | `/academics/setup/year` (via `S/pages/settings/school/legacy-link.tsx:16-22`) |
| `/academics/calendar` | `/calendar`, through a shell static route ahead of the remote's catch-all |

---

## 4. The calendar, as a product

These rules come on top of the merged spec's §4: layout, colour, sheets, drag and undo, Nepali, data honesty and bandwidth.

### 4.1 Layout (HIG: sidebars, split views, toolbars)

**Desktop and iPad landscape**

- A collapsible sidebar holds:
  - **Create**;
  - a BS mini month;
  - **Calendars** (the layers);
  - Other schools, for org admins (M4).
- The toolbar holds:
  - Today, ‹ ›;
  - the title ("Mangsir 2083 · Nov 16 – Dec 15, 2026 · Term 3 · 25 school days");
  - search;
  - the view switcher.

**iPad portrait.** The sidebar becomes a popover.

**Phones**

- A large title, then a segmented control: Schedule, Day, Month.
- Calendars opens in a sheet; "+" sits in the bar, never as a floating button.
- Year opens from the month title.

### 4.2 Views

| View | Content | When |
| --- | --- | --- |
| Month | BS weeks Sun–Sat, AD small, closures filled, multi-day bands, single-day dots with time and title, "+N more"; Saturday quieter | M1 |
| Schedule | Days with something on them, under month headers; search results show here; virtualised | M1 |
| Week and Day (agenda style) | All-day lane (closures, exam bands, staff days), then the day's timed items as a list; Day adds the day's status ("School day 170 of 274 · Upper periods" or "Closed: Bibah Panchami") | M1 |
| Year | 12 BS month grids: term labels, closures, exam days, school days per month, totals (N3) | M1 (v1 by year) |
| Week time grid | 7:00–17:00, school day shaded, timed events laid out, now line in today's column (N2) | M4 |

### 4.3 Creating and editing (M3, on v2)

- **Quick create.**
  - Click or tap an empty day: a popover on desktop, a sheet on a phone. It asks for title, what it is (closure, school event, staff day), all-day or a time, and the dates.
  - **More options** adds audience, grades (a closure for only some grades closes only those), place and notes.
- **Event details.** A popover with Edit, Duplicate, Delete (with undo), and a link to the source: a term, an exam or a fee.
- **Close today.** Principals, VPs and admins, following C-D6:
  - it closes all grades or chosen grades, for one school or (TenantAdmin) several;
  - it stops attendance for those grades;
  - it offers a make-up day;
  - **it tells families** (NT-00).
- **Validation in words, before saving.** "This falls in the Third term exam week." "School days this term drop to 56."
- **Drag-select, move and resize** come in M4 (CA-09). Every drag will have a keyboard "Move to…" path.

### 4.4 Keyboard (desktop)

| Key | Action |
| --- | --- |
| `t` | Today |
| `d` `w` `m` `y` `a` | Day, Week, Month, Year, Schedule |
| `j` / `k` | Next / previous |
| `c` | Create |
| `e` | Edit |
| `Delete` | Delete (with undo) |
| `/` | Search |
| `?` | Help |
| `Esc` | Close |

- Shortcuts are off while typing.
- Everything also works without them.
- Changes are announced through `aria-live`.

### 4.5 Speed and size

- **Navigation:** a month switch takes under 100 ms from cache, and neighbouring months are prefetched.
- **Reads:**
  - One read per layer per range, at most four at a time through `createRequestGate(4)`.
  - v1 day rows come from ADR-04 (school-calendar), not `/calendar-dates`, because the latter reads the whole year per call.
  - The Year view takes one ledger read.
- **Chunk budgets (gzip):** each view is its own chunk.

  | Chunk | Budget |
  | --- | --- |
  | `cal-month` | ≤ 12 kB |
  | `cal-week` (agenda) | ≤ 8 kB |
  | `cal-year` | ≤ 6 kB |
  | `cal-schedule` | ≤ 6 kB |
  | Editor | ≤ 30 kB |
  | M4 time grid | ≤ 14 kB |

- **Today:** `/home` loads no calendar code.

### 4.6 Printing and sharing

- Month and Year print on A4 landscape from a print stylesheet.
- ICS feeds come in M4.

---

## 5. Backend (Lane C, `shoaibrain/edforge`)

- Deploys go through the deployment owner. Infrastructure deploys before code (backend CLAUDE.md change-to-deploy matrix).
- Shared types are published under the `@aibrains/shared-types` pin rules.

### 5.1 Permissions first: BE-PERM-0

- Add `calendar:edit` (create, update and delete events and closures) to the server registry. Holders follow C-D6; the recommendation is TenantAdmin, Principal and VP.
- Move these reads to `calendar:view`: calendar-date, the ADR-04 school-calendar, block and holiday-seed reads, and the new event reads.
- Families get an **audience-filtered** events read instead of `scheduling:view`.
- Align `packages/abac/src/permissions.ts` with the server, enforced by the existing `server-permissions` test.

### 5.2 The event model and the one ledger

**`SchoolEvent`**

- **Identity:** `id` (ULID), `schoolId`, `version`.
- **Content:** `title`, `notes`, `location`.
- **`kind`:**
  - closure: `holiday`, `break`, `weather`, `strike`, `other_closure`;
  - staff day: `teacher_only`, `in_service`;
  - partial day: `early_release`, `late_start`;
  - activity: `school_program`, `conference`, `sports`, `trip`, `graduation`, `other`;
  - `make_up_day`;
  - `override`, which sets a day's school status without an activity. It covers today's operator rows that have only `isInstructionalDay`.
- **Dates and times:**
  - `startDate` and `endDate`, inclusive; stored in AD, returned with BS too.
  - `allDay`, `startTime`/`endTime` (`HH:mm`, school time zone).
  - Events are capped at **60 days**.
- **Audience:** `audience[]`, plus `gradeScope[]`. On a closure, `gradeScope` closes only those grades.
- **`source`:** `manual`, `seed` (with seed id and version) or `migrated`.
- **Recurrence:** M4.
- **Exam weeks stay derived from terms.** They are never copied into events.

**Index for range reads.** Partition `SCHOOL#{id}#EVENTS`, sorted by `startDate`.

- A range read queries `startDate` from `from − 60 days` to `to`, then filters `endDate ≥ from`.
- Writes use optimistic `version` checks (`If-Match`).

**Ledger rules.** For each date, in order:

1. A closure covering all grades: closed.
2. Otherwise a `make_up_day`: a school day, even on a Saturday.
3. Otherwise the school week inside an open year.

A grade-scoped closure marks the day **partial**, with `closedGrades[]`. `early_release` shortens the day without closing it. The resulting ledger fields: `instructional`, `partial`, `closedGrades[]`, `reason`, `termId`, `dayNumber`, `eventIds`.

**One writer.**

- An identity worker recomputes each affected date from events, terms, the school week and the year, and writes the `CalendarDate` row **conditionally on `ledgerVersion`**. Nothing appends to the arrays any more.
- When a year opens, every date in it gets a row.
- An admin "Rebuild school days" action and a nightly drift check keep the projection true.
- ADR-04 reads the projection and passes `partial` and `closedGrades` through.
- Attendance:
  - checks the section's grade against `closedGrades`;
  - bypasses its 5-minute cache for today;
  - once every day of the year has a row, treats a missing row as an error rather than "allowed".

### 5.3 Tasks

| ID | Task | Files (start here) | Done when |
| --- | --- | --- | --- |
| **BE-PERM-0** | §5.1 | `ID/common/constants/permission-registry.ts:82`; `ID/common/entities/role-assignment.entity.ts:234-370`; `ID/schools/calendar-date.controller.ts:54`; `AC/attendance/attendance.controller.ts:103`; `packages/abac/src/permissions.ts` | Accountants read the calendar; parents read only family events; the parity test passes |
| **CF-01** | Generate reads the school's `schoolDays`. Drop the ignored `includeWeekends` and `academicYearId` body fields | `ID/schools/calendar-date.service.ts:518-748`; `calendar-date.schema.ts:327-375` | A Sun–Fri school generates Sun–Fri with no days sent |
| **CF-02** | Weekend comes from the school week in blocks and exam sync. Backfill rows wrongly marked as weekend | `ID/common/entities/calendar-date.entity.ts:246-250`; `ID/calendar-blocks/calendar-block.service.ts:237-266`; `ID/academic-years/academic-years.service.ts:1478` | No Sunday row in a Sun–Fri school reads as weekend; a per-school backfill report |
| **CF-03** | Exam weeks can be cleared (send `null`). Renaming a term updates its text. A regenerate re-syncs exam weeks | `academic-years.service.ts:964-1032, 1366-1533` | Unit tests for clear, rename and re-sync |
| **CF-04** | Overlap warnings cover holidays, breaks, blocks and closures. Terms can't overlap within a year. Exam dates must fall inside their term | `academic-years.service.ts:685, 1315-1364`; `AC/exams/exams.service.ts:66-118` | Error and warning codes the UI shows in words |
| **CF-05** | Range reads: `bsMonth=2083-08` **or** AD `from`/`to`, never an overloaded `month`; validate `limit`; return a cursor. The portal moves to the range read | `ID/schools/calendar-date.controller.ts:53-83`; `calendar-date.service.ts:170-308`; `S/hooks/usePortalCalendarDates.ts:45` (Lane A) | Parents see holidays on the attendance month |
| **CF-06** | Blocks writable under `calendar:edit` (after BE-PERM-0). School-scope checks on `GET /calendar-blocks` and `GET /holiday-seeds` | `ID/calendar-blocks/calendar-block.controller.ts:53,90,105`; `ID/holiday-seeds/holiday-seed.controller.ts` | A principal can add Dashain |
| **CF-07** | Enforce the year status transitions. "Complete" requires the enrollment close, or an override with a reason | `ST/validators/academic-year.ts:31-36`; `academic-years.service.ts:422-454` | `completed → active` refused without an override; audit row written |
| **CF-08** | Activation checks scoped to the current year, with correct paging | `ID/schools/schools.service.ts:1266-1390` | Counts match the planner's checklist |
| **CF-09a** | Audit identity's calendar writes: calendar dates, holidays, year edits, set-current, sessions. Bells and periods follow in CF-09b | `ID/schools/calendar-date.service.ts`, `ID/academic-years/*` | Each write appears in the Activity log |
| **SEED-01** | **2084 holiday set.** Name an owner and a source (the panchang plus the PABSON circular; C-D10). Ship `PABSON:NPL:2084` as `provisional`, with `source` carrying the seed id and version. Move school-only vacations out of the archetype seed into optional "suggested breaks". Retire or regenerate `ID/data/holidays/np-2026-2027.json` from the seed | `ST/locale/holiday-seeds/*`; `ID/data/holidays/index.ts` | `GET /holiday-seeds?archetype=PABSON&year=2084` returns a provisional set; the two lists agree |
| **SEED-02** | Keep seeds as data (a table or S3 JSON with versions) rather than code, so a correction needs no package publish. Re-import is idempotent and reports changes ("3 dates changed") | new | A seed correction ships without a shared-types release |
| **RO-01a** | `POST /schools/:id/academic-years/:yearId/rollover`, with a dry run first. It creates the next year in `planning`, copying terms, the school week and bell schedules (new `effectiveDate`). **Term mapping:** the same BS month and day, clamped to the new month's length; a term ending on a month's last day ends on the new month's last day | `ID/academic-years/*` | Dry run lists every object; a second run changes nothing; Poush 30 → Poush 29 maps correctly |
| **EV-01** | `SchoolEvent` schema and entity; GSI `SCHOOL#{id}#EVENTS` by `startDate`. **Infra first:** the GSI and IAM in `tenant-template-stack-basic` | `ST/schemas/identity/school-event.schema.ts` (new); `server/lib/tenant-template/ecs-dynamodb.ts` | Schema published with consumer pins in the same PR; `cdk diff` shows the GSI |
| **EV-02** | Range read `GET /schools/:id/events?from&to&kind&audience&grade&q&cursor` and `GET …/events/:eventId`. **Routes:** `tenant-api-prod.json`, `route-map.json`, `npm run openapi:generate`, `shared-infra-stack` | `ID/school-events/*` (new); `server/lib/tenant-api-prod.json`, `route-map.json` | p95 ≤ 300 ms for a month, measured from API Gateway latency on internal-dev with 200 events per school |
| **EV-03** | Writes: create, update with `If-Match` (CORS allows the header), delete (soft), under `calendar:edit`; audited | same; CORS config in `shared-infra-stack` | 409 on a version conflict; audit rows |
| **EV-04** | Ledger: the identity worker writes the projection conditionally on `ledgerVersion`; every row of an open year exists; "Rebuild school days" and a nightly drift check. **ADR-04** gains `partial`, `closedGrades`, `reason`, `termId`, `dayNumber`, `eventIds`; attendance applies grade closures and bypasses its cache for today | `ID/school-events/ledger.ts` (new); `AC/common/services/school-calendar.service.ts`; `AC/attendance/attendance.service.ts:127, 2223-2263` | Existing attendance and `shift-profile` tests pass; a grade-closure test passes; the drift check reports 0 on internal-dev |
| **EV-05** | Migration, **additive** behind `calendarV2`:<br/>- blocks, generate breaks, `Holiday` rows and per-day events become `SchoolEvent`s;<br/>- consecutive days merge into one event;<br/>- operator rows with only `isInstructionalDay` become `override` events;<br/>- exam windows are **not** migrated.<br/>Rehearse on a copy of internal-dev data first. Old write endpoints stay until SY-09 | migration script under `scripts/` | Rehearsal report: no lost or duplicated dates; turning the flag off restores v1 |
| **EV-06** | Domain events `calendar.event.*` and `calendar.days.changed`, through the unused publishers | `ID/common/services/identity-events.service.ts:680-731` | Events on the bus; payload documented |
| **NT-00** | Closure notices: SES email to guardians and staff for **closures only**, plus an in-app record. Uses `calendar.event.created`. Respects the stored preferences (`ID/users/users.service.ts:813-840`) | academics messaging or a new notifier | A closure on internal-dev emails the test guardians; preferences honoured |
| **FN-01** | Invoices honour `dueDateFrom`/`dueDateTo`: one `GSI1SK` range query per open status (`issued`, `partially_paid`, `overdue`). New `GET /finance/schools/:id/due-summary?from&to`. Payments honour `dateFrom`/`dateTo` | `FI/invoices/invoices.controller.ts:221-322`; `FI/common/entities/invoice.entity.ts:10,352`; `FI/payments/payments.controller.ts:126-160` | The fee-due layer needs one read; the Overview stops draining invoices |
| **PP-01** | Leave `totalDays` counts school days from the ledger; staff attendance refuses closed days | `ID/common/entities/leave.entity.ts:230-250`; `ID/staff-attendance/staff-attendance.service.ts:83-100` | 3 days of leave over a Saturday and a holiday counts 2 |
| **EX-01** | Exams list honours `startDateFrom`/`startDateTo`; a family read of the exams for their own children | `AC/exams/exams.controller.ts:72-104` | Exams layer and portal exams |

The timetable asks stay BE-CAL-1 to BE-CAL-4 in the merged spec's §5.2: period sets with days and grades and clashes by time; the exam paper schedule; periods in the student-sections read; sections by teacher.

---

## 6. Execution plan

### 6.1 Lanes

| Lane | Owns | This plan's work |
| --- | --- | --- |
| **A** | `packages/**`, `apps/shell/**`, `apps/finance/**` | CK, CA, SY, PD, ST, FL, finance layers, the portal |
| **B** | `apps/academics/**`, `apps/people/**` | CK-07, AB, CAL-B, People calendar awareness |
| **C** | Backend repo | §5.3, plus BE-CAL-1 to 4. Opened as its own session in the backend repo |

The implementation plan's cross-lane rules apply unchanged: disjoint files, `navigateApp`, and a missing primitive goes to Lane A.

### 6.2 Amendments to `hig-implementation-plan.md`

This PR adds these to that plan:

1. **A1 (Settings) scope.** A1 drops G5 (Calendar and terms) and SH-16. The G3 year card links to `/academics/setup/year`. A1 must not rebuild the year wizard or convert the `YearModals.tsx` overlays; SY-09 deletes them.
2. **Design freeze.** Round-2 boards N1–N7 are an approved exception to §0.1: the owner asked for them on 1 Dec 2026.
3. **Routes.** §2.1's closed list gains `/calendar` (with `school`, `view`, `date`, `layers` and `event`), `/academics/setup/year` (with `year`, `panel` and `select`), `/academics/setup/periods`, `?tab=timetable` on classrooms and staff, `?tab=routine` on exams, and the shell static `/academics/calendar` redirect.
4. **Lane B router exception.** AB-01 removes the `calendar` route entry from `apps/academics/src/router.tsx`, after CA-01's shell redirect exists.
5. **i18n.** A new `calendar` namespace, owned by Lane A, holds the shell calendar, year and period strings in `en` and `ne`. `academics` and `people` stay Lane B's.
6. **Page kinds.**
   - `/calendar`: a desktop module root; pushed on phones.
   - Setup pages: pushed.
   - Quick create, holiday import and term edit: focused sheets on phones.
7. **Nav gating.** The Setup items need `scheduling:edit`, so teachers and staff never see them.
8. **Order.** Starting the calendar programme moves A2 (Today) and A3 (Finance) after M2 for Lane A. This is owner decision C-D9.

### 6.3 Frontend tasks

**Phase 1: foundations (Lane A unless marked)**

| ID | Task | Depends | Done when |
| --- | --- | --- | --- |
| FL-01 | `calendarHomes` per-tenant flag controlling the new nav items and the redirects | — | Off: today's routes; on: new homes plus redirects |
| CK-01 | `@edforge/date-utils` calendar core: `bsMonthMatrix`, `bsRange`, `rangeKey`, `schoolWeek`, `layoutAllDay`, `periodDay`, `nowPeriod` | — | Tests: Ashadh 2083 (32 days), Poush 2084 (29), Sun–Fri weeks, year boundaries |
| CK-02 | One BS month and weekday names table (C-D1); delete the duplicates (`date-utils/constants.ts` and `converter.ts`, `S/components/calendar/months.ts`, the `bsOf` in `F/lib/finance/calendar.ts`, the portal inline helpers) | — | One spelling on every screen; `rg` finds no other table |
| CK-03a | `packages/ui/src/components/calendar/`: `CalendarShell`, `MiniMonth`, `LayerList`, `CalendarToolbar`, `MonthView`, `EventChip` | F0b | Phone, iPad and desktop fixtures and `ne` labels tested; `cal-month` ≤ 12 kB |
| CK-03b | `ScheduleView`, and `WeekView`/`DayView` in agenda style (all-day lane plus timed list) | CK-03a | `cal-week` ≤ 8 kB, `cal-schedule` ≤ 6 kB |
| CK-03c | `YearView` | CK-03a | `cal-year` ≤ 6 kB |
| CK-03d | `EventPopover`, `QuickCreate`, `KeyboardHelp`, `useCalendarKeyboard` | CK-03a | A keyboard-only create script passes |
| CK-04 | Shared query keys in `@edforge/config` (`calendarKeys`, `yearKeys`, `termKeys`, `schoolConfigKeys`) and an invalidation helper; the shell adopts them | — | An edit in one app refreshes the others (shared `QueryClient` test) |
| CK-05 | `CalendarSource` adapter: v1 (ADR-04 school-calendar, grading periods, blocks; read only) and v2 (events plus ledger), chosen by `calendarV2` | CK-01, BE-PERM-0 | Same view from v1 and v2 fixtures |
| CK-06 | Delete FullCalendar (`apps/shell/package.json:30-34`), `fullcalendar-theme.css`, `WeekTimetable`, the six unused calendar hooks and the stale `e2e/tests/calendar-blocks.spec.ts` | — | `rg` finds no imports; the bundle shrinks |
| CK-07 (B) | Academics and People adopt the shared keys; delete `A/components/overview/AcademicCalendarBar.tsx` and the month helpers in `A/lib/school/calendar.ts` and `P/lib/people/month.ts` | CK-01, CK-04 | An academics edit refreshes the shell (test); `rg` clean |
| CK-08 | The timetable building blocks from CAL-0 (merged spec §6.1): `DayPills`, `PeriodList`, `WeekGrid` (view mode; edit mode replaces `guided-form/WeekGrid`), `AgendaList`, `RoutineMatrix` | CK-01 | CAL-B1 can build C4 from them |
| QA-03 | `check:hig` scope for `packages/ui/src/components/calendar` (baseline 0) | CK-03a | Ratchet runs on the folder |

**Phase 2: the calendar app (Lane A)**

| ID | Task | Board | Depends | Done when |
| --- | --- | --- | --- | --- |
| CA-01 | `/calendar` route, module context, URL state (with `school`), entry points, parents redirected to the portal; shell static `/academics/calendar` → `/calendar` | — | CK-03a | Back restores view and date; a shared link opens the named school |
| CA-02 | Month view, read only (v1) | N1 | CK-05 | Matches N1 at 1440, 1024 and 820; no sideways scroll at 360 |
| CA-03 | Week and Day, agenda style | (N2 all-day lane) | CA-02 | Day shows the school-day status line |
| CA-04 | Year view | N3 | CK-03c | One read per year (v1: ADR-04 for the year) |
| CA-05 | Schedule view and search | N6 | CK-03b | The phone default; virtualised; v1 searches loaded ranges |
| CA-06 | Layers sidebar, phone Calendars sheet, layer permissions, per-person persistence | N1, N7 | CA-02 | Layers without permission are hidden; the permission matrix test covers six roles |
| CA-07 | Quick create and editor on v2, including grade-scoped closures; old single-day write UIs retire | N1 | EV-03 | Keyboard-only create passes |
| CA-08 | Event popover: edit, duplicate, delete with undo, open the source | N2 | CA-07 | Undo restores the exact previous state |
| CA-10 | Keyboard shortcuts and help, focus management, `aria-live` | — | CA-02 | Keyboard-only scripts pass |
| CA-11 | "Close today": some or all grades; one school, or several for TenantAdmin; stops attendance; offers a make-up day; triggers NT-00 | — | CA-07, EV-04, NT-00 | Attendance refuses the closed grades the same day |
| CA-12 | Print stylesheets for Month and Year | — | CA-04 | A4 landscape with BS headers |
| CA-13a | Portal calendar, read: audience-filtered events and closures; replaces `PortalCalendarGrid` and the Mon–Fri `PortalWeekTimetable` (CAL-A2) | — | CA-05, BE-PERM-0, CF-05 | Parents see holidays and closures |
| CA-13b | Portal exams and own fee due dates | — | CA-13a, EX-01, FN-01 | — |
| CA-14 | Today's "This week" row and a closure banner; admin KPIs show the next closures | — | CA-02 | `/home` loads no calendar chunk |
| CA-03T | **M4:** the Week time grid (N2) | N2 | CA-03 | `cal-week-grid` ≤ 14 kB |
| CA-09 | **M4:** drag-select, move and resize, with keyboard "Move to…" | — | CA-07 | Undo works; keyboard path tested |

**Phase 3: moving setup out of Settings**

| ID | Lane | Task | Board | Depends | Done when |
| --- | --- | --- | --- | --- | --- |
| SY-01 | A | `/academics/setup/year` route; Setup nav item "School year" (`scheduling:edit`); redirects behind FL-01 | — | FL-01 | Old links land on the right panel (QA-01) |
| SY-02a | A | Planner read: year switcher, status, figures, the 12-month timeline (terms, exam weeks, closures, school days) | N4 | CK-03a | Matches N4; numbers equal ADR-04's |
| SY-02b | A | Inspector panel (URL `select=`) and every overlay as `Sheet`/`ConfirmSheet` | N4 | SY-02a | No hand-built overlays in the planner |
| SY-03 | A | Terms editor: sessions and grading periods shown as one "Term" (exam week, marks due, report cards); server warnings in words | N4 | CF-03, CF-04 | Edit and clear an exam week on internal-dev |
| SY-04 | A | Holiday sets: pick a seed (archetype, region, year), preview, apply through the existing generate and block writes (exception in §0.7), and re-import with a diff. TenantAdmin can apply to several schools | N4 | CF-01, CF-02, CF-06, SEED-01 | 2084 imports on internal-dev with Sun–Fri correct; a re-import shows "no changes" |
| SY-05 | A | School week moves here from About; lock rule plus a TenantAdmin override with a reason | N4 | — | About no longer shows school days |
| SY-06 | A | Open the year (the checklist equals `activation-requirements`); close the year (results, promotion, close) as a page step | N4 | CF-07, CF-08 | The checklist matches the server; "Complete" can't skip promotion |
| SY-07 | A | Plan next year, using RO-01a plus SY-04 | N4 | RO-01a, SY-04 | **2084 planned end to end on internal-dev by 1 Falgun** |
| SY-08 | A | Phone planner: months by term (G5), terms list, actions sheet | — | SY-02a | Matches G5 at 390 and 360 |
| SY-09 | A | Delete the old planner: `SchoolYearSetup` and its steps, `YearModals`, `HolidaysStep`, `DateEditPanel`, `BlocksPanel`, `BlockDrawer`, `MonthGrid`, `YearStrip`, `RebuildCalendarCard`, `academic-setup/*`; move their tests | — | SY-07, CA-07 | `rg` clean; the `check:hig` overlays count drops by 4 or more |
| PD-01 | A | `/academics/setup/periods` route and nav; `?step=day` redirect | — | FL-01 | Lands from the old link |
| PD-02 | A | Period sets view: grouped by the `periodSet` label, read only, with the timeline and table. Days and grades become editable once BE-CAL-1 lands (M4) | N5 | CK-01 | Matches N5 read-only |
| PD-03 | A | Period editor (overlap checks live); school hours derived and written to the school configuration; About loses its school-day section | N5 | PD-02 | About shows identity only; an overlap is refused in words |
| PD-04 | A | Exam-day set (`exam_day` preset) | N5 | PD-02 | Create one from the preset on internal-dev |
| PD-05 | A | Delete `SchoolDayStep`, `BellScheduleCard`, `ClassPeriodsPanel`, `PeriodDrawer`, `ScheduleEditModal`; move tests | — | PD-03 | `rg` clean |
| ST-01 | A | Settings: remove "Calendar & terms"; fix previews, Getting Started, the attendance card link (`S/components/home/AttendanceBySectionCard.tsx:159-164`), breadcrumbs and the `legacy-link` map. Behind FL-01, after SY-07 | — | SY-07, PD-01 | No link points to `/settings/school/year` |
| AB-01 | B | Delete `A/routes/calendar/**` and its route entry (amendment 4), locale keys and test | — | CA-01 | `/academics/calendar` opens the calendar |
| AB-02 | B | "Mark a day closed" (`AttendanceTab.tsx:210-214`) links to `/calendar?date=…` now; the `create=closure` parameter is added after CA-07 | — | CA-01 | The link opens that date |
| AB-03 | B | "No current year" empty states (`AttendanceTab.tsx:162`, `GradebookTab.tsx:148`, `OverviewToday.tsx:50`, `grades/report-card.tsx:125`) link to `/academics/setup/year` | — | SY-01 | All four link (test) |
| AB-04 | B | Attendance month views read ledger fields (`partial`, `closedGrades`) under v2 | — | EV-04, CK-07 | A grade closure shows in the monthly report |

**Phase 4: layers from other modules**

| ID | Lane | Task | Depends | Done when |
| --- | --- | --- | --- | --- |
| FN-02 | A | Fee-due layer; Finance › Overview "Coming due" links to `/calendar?layers=fees`; the Overview uses the due summary | FN-01 | One read; drains removed |
| FN-03 | A | Billing months layer: unbilled BS months (`F/components/overview/needs-you.ts:56-70`) and labelled bill runs | FN-02 | — |
| PP-02 | B | Leave board, `DayStrip`, staff attendance and `workingDaysOff` use the ledger | EV-04, PP-01 | A holiday shows as closed on the leave board |
| PP-03 | A | Staff-leave layer for leads | PP-01 | Hidden for non-leads |
| EX-02 | A | Exams layer (staff) | EX-01 | — |
| CAL-B1–B4 | B | Timetables (merged spec), built on CK-08 and reading period sets | CK-08, PD-02 | As in the merged spec |

**Quality tasks in every slice:**

- **QA-01:** an e2e check that every redirect lands, plus `@phone` specs per slice. These are written but unexecuted while CI is refused.
- **QA-02:** `en`/`ne` parity, using the existing `locale-parity.test.ts`.
- **AN-01:** analytics events `calendar_view`, `calendar_layer_toggle`, `event_create`, `closure_create`, `year_rollover`.
- **RB-01:** each slice states its rollback: the flag off, plus the previous route.

**M4 and later:**

| ID | Task |
| --- | --- |
| RC-01 | Repeating events with BS-aware rules |
| NT-01 | Reminders beyond closures (exams, fee due dates); un-hide the Preferences notifications card |
| IC-01 | ICS feeds per audience |
| OG-01 | Organization overlay and shared holiday sets across schools |
| RG-01 | Region holiday profiles and the seed generator in CI |
| AT-01 | Attendance cut-off setting and the I2 live strip |
| CF-09b | Audit bells and periods |

### 6.4 Order and dates

```
Lane C  BE-PERM-0 ─► CF-01..08, CF-09a ─► SEED-01 ─► RO-01a ─► EV-01 ─► EV-02/03 ─► EV-04 ─► EV-05 ─► EV-06, NT-00 ─► FN-01, PP-01, EX-01 ─► SEED-02, BE-CAL-1..4
Lane A  F0b ─► A1 (reduced) ─► FL-01, CK-01..03a, CK-05, CK-06 ─► CA-01, CA-02, CA-05, CA-06 ─► SY-01, SY-02a, SY-03, SY-05, PD-01, PD-02
        ─► SY-04, SY-06, SY-07 (M2) ─► ST-01, SY-08 ─► CK-03b..d, CK-04, CA-03, CA-04, CA-10, CA-14 ─► CA-07, CA-08, CA-11 (v2) ─► SY-09, PD-03..05
        ─► CA-13a/b, FN-02/03, PP-03, EX-02 ─► A2, A3 (C-D9) ─► CK-08 for Lane B as soon as F0b lands
Lane B  B1..B5 (HIG) ─► AB-01..03 ─► CK-07 ─► CAL-B1..B2 ─► PP-02, AB-04 ─► CAL-B3..B4 (M4)
```

**CK-08 goes early.** Lane A builds it right after CK-01, so Lane B isn't blocked on CAL-B1.

| Milestone | By | Contents |
| --- | --- | --- |
| **M1** | 1 Magh 2083 (15 Jan 2027) | BE-PERM-0; CF-01..08 and CF-09a on production; SEED-01 (2084 provisional); FL-01; CK-01, CK-02, CK-03a, CK-05, CK-06, CK-08; `/calendar` Month, Schedule and layers read-only; planner read with terms and school week; Periods read-only |
| **M2** | **1 Falgun 2083 (14 Feb 2027)** | RO-01a; SY-04 (2084 import, multi-school); SY-06; **SY-07 Plan next year**; ST-01 and redirects switched on per tenant after SY-07 passes on internal-dev; AB-01..03. The old planner stays reachable behind FL-01 until SY-09 |
| **M3** | 1 Baisakh 2084 (15 Apr 2027) | EV-01..06; CA-07, CA-08, CA-10, CA-11 (editing on v2); NT-00 closure notices; CK-04, CK-07; CA-03, CA-04, CA-14; FN-01/02; PP-01/02; EX-01/02; CA-13a/b; SY-09; PD-03..05; CAL-B1..B2 |
| **M4** | After Baisakh 2084 | CA-03T time grid; CA-09 drag; CAL-B3..B4; BE-CAL-1 → PD-02 editing; RC-01, NT-01, IC-01, OG-01, RG-01, AT-01, SEED-02 |

**If M2 slips:** schools plan 2084 in the old planner, which stays reachable behind FL-01. The 2084 seed (SEED-01) and RO-01a still help them, because the old planner can import and roll over through the same endpoints.

### 6.5 Each slice's PR

Each PR follows the implementation plan's §2 and §6: route first, desktop preserved, deletions in the same PR, gates within the workstation limits, and the 6-line packet on #717. Calendar checks on top of that:

- **BS correctness:** 32- and 29-day months, Sun–Fri, year boundaries; the same date in BS and AD everywhere.
- **Access:** keyboard-only scripts; the role permission matrix (six roles) per layer.
- **Speed:** each view's chunk budget, and no calendar code on `/home`.
- **Data:** v1/v2 adapter parity on one fixture.
- **Rollback:** the flag state stated.

---

## 7. Design boards in this PR (round 2)

| ID | Board | Size | Ships |
| --- | --- | --- | --- |
| N1 | Calendar, Month: sidebar (Create, BS mini month, Calendars), toolbar, grid, quick-create popover | 1440 × 900 | Read M1; quick create M3 |
| N2 | Calendar, Week with the time grid, school day shaded, timed events, now line, event details | 1440 × 900 | The target for CA-03T (M4); its all-day lane and details popover ship earlier |
| N3 | Calendar, Year: 12 BS months, closures, exam days, school days per month (real 2083 data) | 1440 × 900 | M1 |
| N4 | School year planner: status, figures, 12-month timeline, Term 3 inspector, Plan 2084 | 1440 × 900 | M1 read; M2 actions |
| N5 | Periods and bells: sets with days and grades, timeline, periods table | 1440 × 900 | M1 read; editing M3; days and grades M4 |
| N6 | Calendar on a phone: Schedule | 390 × 844 | M1 |
| N7 | Calendar on a phone: the Calendars sheet | 390 × 844 | M1 |

---

## 8. Open decisions

| # | Question | Recommendation |
| --- | --- | --- |
| C-D1 | Nepali month spellings (still open from the merged spec) | Common usage (असोज, पुष, फागुन, Baisakh), from one table (CK-02) |
| C-D5 | `/calendar` as its own desktop module, or under Academics? | Its own module: it shows Finance and People layers, and teachers open it daily |
| C-D6 | Who holds `calendar:edit` and can close the school? **Decide before BE-PERM-0 and EV-03** | TenantAdmin, Principal and VP for their school; TenantAdmin for many schools |
| C-D8 | `calendarV2` rollout | Internal-dev at the start of M3; the pilot tenant after two clean weeks, still inside M3 |
| C-D9 | Move A2 (Today) and A3 (Finance) after M2 for Lane A? | Yes: the 2084 deadline is fixed; Today and Finance phone work lands right after M2 |
| C-D10 | Who owns the yearly holiday set, and from what source? | An engineering owner for the 2084 seed (SEED-01) from the panchang and the PABSON circular, marked provisional until PABSON confirms; data-driven seeds after that (SEED-02) |

---

## 9. Review log

An independent review of revision 1 found 5 blockers, 8 majors and some minor points. Each line says what changed in revision 2.

| Finding | Change |
| --- | --- |
| **Evidence:** VP "holds `calendar:edit`" is frontend-only; the server's `calendar` has only `view` | §2.2 rewritten for the frontend map vs the server |
| **Evidence:** `GET /calendar-dates` needs `scheduling:view` and reads the whole year per call | §2.2 and §2.3; v1 reads move to ADR-04 (§4.5, CK-05) |
| **Evidence:** the exam-window citation pointed at a comment; the code only sets | §2.3 and CF-03 cite `:964-981` |
| **Evidence:** the attendance card links to `/settings/organization`; components ≈ 3,080 lines with tests | §2.1 corrected |
| **B1** A days ledger already exists (ADR-04) | §0.4 and §5.2: ADR-04 is the ledger; EV-04 extends it |
| **B2** The permission model doesn't exist on the server; v1 reads fail for accountants; parents' `scheduling:view` is too broad | BE-PERM-0 first (§5.1); CF-06 under `calendar:edit`; C-D6 decided before EV-03 |
| **B3** The write-through ignores storage limits and concurrency; the index can't answer range reads; deploy steps missing | §5.2: one writer, conditional writes, every row materialized, rebuild and drift check, attendance cache bypass; GSI keyed by school with a 60-day window; EV-01–03 carry infra, route and CORS steps |
| **B4** The Falgun path was chained to the event model; the fallback was self-defeating; A2/A3 moved silently | §0.6, §6.4: M2 needs CF, SEED-01, RO-01a, SY-04 (existing paths), SY-07; EV and editing move to M3; redirects and ST-01 wait for SY-07 behind FL-01; old endpoints stay until SY-09; C-D9 makes the A2/A3 move an owner decision |
| **B5** The 2084 seed had no source; the 2083 seed holds one school's vacations; corrections need a publish | SEED-01 (owner, source, provisional, vacations split out) and SEED-02 (seeds as data, diffs); C-D10 |
| **M1** CK dropped CAL-0's timetable building blocks | CK-01 adds `periodDay`/`nowPeriod`; CK-08 adds `DayPills`, `PeriodList`, `WeekGrid`, `AgendaList`, `RoutineMatrix`, built early for Lane B |
| **M2** Ledger rules too simple (make-up days, grade closures, early release) | §5.2 precedence; `partial` and `closedGrades`; attendance checks the section's grade |
| **M3** Migration created a second source and had no rollback | EV-05: exam weeks stay derived, days merged, `override` kind, additive behind the flag, rehearsal |
| **M4** The time grid and drag contradicted the merged spec and overloaded the budget | §0.8 and §4.2: agenda-style Week until M4; CA-03T and CA-09 in M4; per-view budgets |
| **M5** Multi-school actions were missing; the URL had no school | SY-04 and CA-11 apply to several schools for TenantAdmin; `school=` in the URL |
| **M6** Unstated conflicts with the implementation plan | §6.2 lists all eight amendments |
| **M7** Task quality: missing "done when" checks, oversized tasks, missing tasks | Every task has a done-when; CK-03, SY-02 and CA-13 split; RO-01a term mapping defined; EV-02 measurement defined; FL-01, QA-01..03, AN-01 and RB-01 added; AB-02 decoupled from CA-07 |
| **M8** Closures shipped before anyone was told | NT-00 in M3 with CA-11; CA-14 closure banner; portal closures in CA-13a |
| **Minors** `bsMonth` param; one GSI query per status; parents sent to the portal; `calendar` in `detectModuleFromPath` | CF-05, FN-01, §3.1 |

---

## 10. Edge cases (round 3)

Added after HQ approved this plan (C-D5, C-D6, C-D8, C-D10; C-D9 overtaken because A2 and A3 merged). Boards N8–N12 are in [`mobile-prototypes/calendar/`](mobile-prototypes/calendar/README.md#round-3-edge-cases).

### 10.1 Several period sets in one school

PABSON schools run Lower (Grades 1–3, 10:00–2:30), Upper (4–10, 10:00–4:00) and a Fri set. Rules:

- **One timeline, labelled rows.** A teacher's day (N8) and the portal day merge every set the person touches into one list in clock order. Each row carries a set tag ("Lower", "Upper") as text, never colour alone; Upper is the solid tag because more grades use it.
- **Periods are named with their set** ("Upper P3"). Period numbers alone mean nothing across sets.
- **Friday says so on the pill** ("Fri set") so a teacher isn't surprised by shorter periods.
- **Overlaps are time-based.** Lower P3 11:35–12:15 and Upper P3 11:45–12:30 is a clash even though the numbers match. Show it inline under the first row, in words, with "Fix in the timetable". Real detection needs BE-CAL-1; until then the client may compute it from period times it already has, and must label it "possible overlap".
- **Resource view gets "By period | By time"** (N9). By period stays the default when the school has one set; By time becomes the default when a day mixes sets. By time draws each set as a lane above the grid (breaks hatched) and places classes by real times.
- **Schedule (agenda) line for a mixed day** reads "Lower and Upper periods", not one set.

### 10.2 BS month lengths and year boundaries

- **Every grid is built from `getBsMonthDays`, never 30.** 2083 has a 32-day Ashadh; 2084 has a 32-day Ashadh and a 29-day Poush.
- **Month view keeps fixed weeks of 7.** Leading and trailing days from the next or previous month are dimmed. The first day of the next month is labelled with its month name ("1 Magh"), as N10's last cell shows.
- **Titles state the AD span and the length** when it isn't 30 or 31 days: "Dec 17, 2027 – Jan 14, 2028 · 29 days".
- **Year cards show each month's length and starting weekday** (N11), and bold the unusual lengths.
- **Crossing the year** (Chaitra 2083 → Baisakh 2084) keeps the same view and puts "School year 2084 · Planning" in the title line until the year opens. Events from a year still in planning show only to people with `scheduling:edit`.
- **Tests (CK-01):** Ashadh 2083 and 2084 (32), Poush 2084 (29), Chaitra 2083 → Baisakh 2084, and a week that crosses the year.

### 10.3 Provisional holidays (C-D10)

- **Every seeded holiday carries `source.status`** (`provisional` or `confirmed`; see issue shoaibrain/edforge#1603, SEED-01).
- **Provisional is a mark plus a word.** Cells get an outline and a light hatch (N10). Lists and detail cards get the "Provisional" tag. Never colour alone, and never the amber used for warnings.
- **The first provisional month shows one note** above the grid: "2084 holidays come from the panchang. Dates with this mark may move when the PABSON circular confirms them." It dismisses per person.
- **Fixed BS dates count as confirmed** (New Year, Republic Day, Constitution Day, Prithvi Jayanti, Maghe Sankranti, Democracy Day). Lunar dates stay provisional until the circular.
- **Confirming is a diff, not a silent overwrite** (N11):
  - the planner shows "Confirmed set ready", what stays and what moves, and the effect on school days and exam weeks;
  - schools apply it with one action, and TenantAdmin can apply it to all their schools;
  - the school's own breaks are never touched.
- **Counts and attendance treat a provisional closure as a closure.** Only its label differs.

### 10.4 iPad split view and keyboard

- **Width decides the layout, not the device:**

  | Window width | Layout |
  | --- | --- |
  | ≥ 1024 | Desktop: sidebar visible |
  | 768–1023, including iPad two-thirds Split View | Sidebar behind a toolbar button, the full toolbar, Week as the agenda (N12) |
  | < 768, including iPad half and one-third Split View | The phone layout with the tab bar |

  Resizing a split keeps the date, view and selection.
- **Hardware keyboards on iPad** get the same shortcuts as desktop. Holding ⌘ shows the shortcut panel (N12), which the `?` key also opens on desktop.
- **Shortcuts:**
  - The §4.4 shortcuts stay the same.
  - New for timetable editing: arrow keys move between classes, Return opens, **⇧M opens "Move to…"** (plain M stays Month), ⌫ deletes with undo, ⌘Z and ⇧⌘Z undo and redo.
  - "Move to…" (N9) lists only valid slots first, then blocked ones with the reason, and is the keyboard path for every drag (CA-09, CAL-B3).
- **Focus is always visible:** a 2 px ring with a gap, as on N9's focused class. Arrow-key focus skips breaks and empty slots unless the user is moving a class.
