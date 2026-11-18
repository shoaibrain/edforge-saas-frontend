# Classroom create & edit: rules and referential integrity

Nov 17, 2026

## Summary

Adding and editing a classroom becomes one guided page, `/academics/classrooms/create` and `/academics/classrooms/:sectionId/edit`. Teacher clashes, room clashes, capacity and missing periods all show before the person saves.

The pages follow the approved [EdForge Classrooms canvas](../classrooms-create-edit/index.html): new, clashes caught before save, and edit. They reuse the guided-form building blocks shipped for Courses.

The frontend ships first on the design epic branch (#526), saving through today's section endpoints. The rules that need new storage or new endpoints go to the Platform Core backend epic and are stubbed on the page with the "waiting on the backend" notice, as on Courses.

**Scope:** the classroom (Ed-Fi Section) and the links it needs: course offering, class periods, location, teachers. Students join through the existing enrollment flow, now limited to the course's grades. The Classrooms list, detail page, gradebook and attendance screens are separate pages for later.

## Data model: EdForge classroom and Ed-Fi Section

An EdForge classroom is an Ed-Fi **Section**: one course, offered in one session, taught by named staff, in a room, at set times. Ed-Fi reporting reads it through the links below, so each link must point at a record that exists and fits.

| EdForge field | Ed-Fi element | Set on the page | After creation |
| --- | --- | --- | --- |
| `sectionNumber` | SectionIdentifier | Step 2, with the next free value suggested | Editable until attendance or grades exist, then locked |
| `courseId` + term | CourseOffering (course + school + session) | Step 1; the offering is found or made by the server | Locked |
| `academicYearId`, `termId` | Session | Step 1 | Locked |
| `sectionName` | SectionName | Step 2, optional | Editable |
| `maxEnrollment` | (EdForge only; Ed-Fi has no capacity) | Step 2 | Editable, not below current enrollment |
| `primaryTeacherId` | StaffSectionAssociation, position Teacher of Record | Step 3 | Changed with an effective date |
| `coTeacherIds` | StaffSectionAssociation, position Assistant Teacher or Support Teacher | Step 3, with a role each | Changed with an effective date |
| `classPeriodId` (one today) | ClassPeriods (a list) | Step 4, one or more meetings a week | Changed with an effective date |
| `locationId` | Location (classroom identification code) | Step 4 | Changed with an effective date |
| new: `educationalEnvironment` | EducationalEnvironmentDescriptor (Classroom, Laboratory, Online…) | Step 2, default Classroom | Editable |
| new: `instructionLanguage` | InstructionLanguage (LanguageDescriptor) | Step 2, optional (English, Nepali…) | Editable |
| enrolled students | StudentSectionAssociation | Not on this page; enrollment flow | Only students in the course's grades |

**What the server stores today** (academics `sections.service.ts`, shared-types `course-section.schema.ts`): one `classPeriodId`, one `locationId`, a primary teacher id, a list of co-teacher ids without roles, and an optional `courseOfferingId` that the form leaves blank. Rows are soft-deleted (`isActive: false`), never removed.

**Gaps this design closes:** several meetings a week, a role for each co-teacher, teacher and schedule history, and the course offering always set, so every classroom reports as a real Ed-Fi Section.

## Rules the server enforces today

From `sections.service.ts` in the academics service. The new pages must keep every one of these and show it before save where they can.

| Rule | Where | Today's behaviour |
| --- | --- | --- |
| Course exists and is active | create | 404 / 400 "inactive and cannot have new sections" |
| School and teacher of record exist | create, update | 404 |
| Each co-teacher exists | create | 404 |
| Academic year exists and is not closed | create | 400 "is {status} and cannot accept new sections" |
| Class period falls inside school hours | create | 400, time range only; the day is not checked |
| Section number is unique for the course | create, update | 409 "already exists for this course" |
| Capacity is not below current enrollment | update | 400 "Cannot set capacity to N" |
| Cannot delete with students enrolled | delete | 400; delete is a soft delete |

**Weak spots to fix on the backend:**

- **The number check is a prefix match.** It queries `SECTION#{courseId}#{sectionNumber}` with `begins_with`, so adding "1" fails when "10" exists. It also counts soft-deleted classrooms and every past year, so an identifier can never be reused next year. Ed-Fi only needs SectionIdentifier unique within the course offering (course, school, session).
- **A missing period or room is saved silently.** If the period or location lookup fails, the classroom is stored without its name or room number and only a server warning is logged.
- **No clash checks.** Two classrooms can put the same teacher, or the same room, in the same period.
- **Co-teachers are not checked on update**, and their roles are not stored.
- **The course offering is left blank** because the form never sets it, so Ed-Fi exports have no CourseOffering to point at.

## New rules

**Blocking** rules stop the save, and the server must enforce them, not just the page. **Warnings** show in the rail's checks and are acknowledged in the save confirmation, as on Courses.

| # | Rule | Kind | Message on the page |
| --- | --- | --- | --- |
| R1 | The identifier is unique among active classrooms of the same course in the same session (exact match, not prefix) | Blocking | "Section B already runs for Science 7 this year. Next free: C." |
| R2 | The teacher of record and each co-teacher are not already teaching at the same period on the same day | Blocking | "Ms Sharma teaches 8A Maths on Sun P3." |
| R3 | The room is not already used at the same period on the same day | Blocking | "Room 204 has 7B Nepali on Tue P5." |
| R4 | Capacity is at least current enrollment | Blocking (exists on update) | "32 students are already in this classroom." |
| R5 | Capacity is at most the room's seats | Warning | "Room 204 seats 30; capacity is 35." |
| R6 | The course is active, and the year is open | Blocking (exists) | "Science 7 is inactive. Turn it back on to add classrooms." |
| R7 | Every meeting falls inside school hours on a school day | Blocking | "Saturday is not a school day." |
| R8 | Weekly meetings match the course's periods per week | Warning | "Science 7 needs 6 periods a week; 4 are placed." |
| R9 | Teacher's weekly load stays under the school limit (default 30 periods) | Warning | "Ms Sharma would teach 32 periods a week." |
| R10 | A person is listed once: the teacher of record is not also a co-teacher | Blocking | "Ms Sharma is already the teacher of record." |
| R11 | The course offering is found or created from course + school + session; never left blank | Server, silent | none |
| R12 | A period or room that cannot be found fails the save | Blocking | "That room no longer exists. Pick another." |

**Enrollment (already decided in T2):** a student joins a classroom only if their grade is one of the course's grades. The page says so under the course picker: "Only Grade 7 students can join this classroom."

**How clashes are found (R2, R3):** a meeting is a day of the week plus a class period. Two meetings clash when they share day and period, the classrooms overlap in session dates, and both are active. A classroom never clashes with itself on edit. Clashes are checked for every teacher on the classroom, not just the teacher of record.

## Edit and lifecycle

Editing a classroom must never rewrite history that attendance, grades or reports already rest on.

| What changes | Rule | Shown on the page |
| --- | --- | --- |
| Course, school, year, term | Locked once created. To move students, close this classroom and open a new one. | Lock icon with a one-line reason |
| Identifier | Editable until the first attendance or grade is recorded, then locked | Lock appears with "Attendance has been taken" |
| Name, capacity, environment, teaching language | Editable any time; capacity follows R4 and R5 | Plain fields |
| Teacher of record or co-teacher | Changed **from a date**. The old StaffSectionAssociation gets an end date; a new one starts on the chosen date. Past attendance stays with the teacher who took it. | "Change teacher" opens a date picker, default today |
| Meetings and room | Changed from a date. Past attendance keeps the old periods. Clash checks (R2, R3) run from the new date forward. | Same date picker; the timetable shows the new week |
| Close classroom | Sets an end date and stops new enrollment. Blocked while students are still enrolled: move or withdraw them first. Soft delete (`isActive: false`) is only for classrooms created by mistake with no students. | Danger zone at the foot of the page |

**Impact before save:** on edit, the save confirmation lists what the change touches: "32 students, 4 attendance days, 2 teachers notified." This mirrors the Courses impact panel.

## Frontend now, backend later

No backend deploy happens in this phase. The pages ship on the design epic branch and save through today's `POST /sections` and `PATCH /sections/:id`. Anything the server cannot do yet calls `backendPending(feature, endpoints)`, which logs the missing endpoint and shows the "waiting on the backend" notice, as on Courses.

**Checked in the browser now, from data the page already loads:**

- R1 identifier: the school's classrooms (`useSections`) give the identifiers already used for the course in the chosen year; the page suggests the next free letter. The server's 409 is still the final word.
- R2 and R3, limited: today a classroom has one class period and no day, so it meets in that period every school day. The page flags another active classroom in the same year with the same period and the same teacher or room.
- R4, R5: current enrollment from the classroom; room seats from `capacity` on the location (`useSchoolLocations`), when set.
- R6: course status from the course list; year status from the school's years.
- R8: the course's `periodsPerWeek`.
- R9: count the teacher's classrooms' periods from `useSections`.
- R10: plain form check.

**Stubbed until Platform Core ships it:**

- Placing more than one meeting a week on the timetable. The week grid is built and works; saving it sends the first meeting as `classPeriodId` and calls `backendPending` for the rest.
- Co-teacher roles (saved as plain co-teacher ids until then).
- Changing a teacher, meetings or room from a date (edit saves the change as of today and shows the notice).
- The identifier lock after attendance, the impact count, and "Close classroom" with an end date.
- "Suggest free times" across all of the school's classrooms; until then it uses the classrooms the page has loaded.

Every stub is listed in one place (`classroom-checks.ts`) so wiring it later is a single pass, as `course-checks.ts` was for Courses.

## Proposed API contract (for Platform Core)

This is a proposal to hand to the Platform Core agent. They own the final shape, and nothing is built until they acknowledge it.

**Section body changes** (shared-types `course-section.schema.ts`):

- `meetings: { classPeriodId, dayOfWeek }[]` replaces the single `classPeriodId`. During migration, a stored `classPeriodId` reads as that period on every school day.
- `staff: { staffId, position: 'TeacherOfRecord' | 'AssistantTeacher' | 'SupportTeacher', beginDate, endDate? }[]` replaces `primaryTeacherId` + `coTeacherIds`. Keep `primaryTeacherId` on reads as the current Teacher of Record, for the list pages.
- `educationalEnvironment`, `instructionLanguage`: optional descriptor codes.
- `courseOfferingId`: always set by the server on create.
- `effectiveDate` on update: changes to `staff`, `meetings` and `locationId` take effect from this date.

**New endpoints:**

| Endpoint | Returns |
| --- | --- |
| `GET /sections/identifier-availability?courseId&academicYearId&identifier` | `{ available, suggestion }` |
| `POST /sections/check` (the draft classroom, with `sectionId` on edit) | `{ issues: [{ code, severity, meta }] }`, every R-rule at once, nothing saved |
| `GET /sections/availability?schoolId&academicYearId&staffIds&locationId` | busy cells: `{ dayOfWeek, classPeriodId, reason: 'teacher' or 'room', sectionId, label }[]`, for the week grid |
| `GET /sections/:id/impact` | `{ enrolled, attendanceDays, gradeEntries, hasAttendance }` |
| `POST /sections/:id/close` `{ endDate }` | the closed classroom; 409 while students are enrolled |

**Error codes** (body `{ code, message, meta }`, branched on `code` as for Courses):

| Code | Rule | `meta` |
| --- | --- | --- |
| `SECTION_IDENTIFIER_TAKEN` | R1 | `{ identifier, suggestion }` |
| `SECTION_TEACHER_CLASH` | R2 | `{ staffId, dayOfWeek, classPeriodId, sectionId, label }` |
| `SECTION_ROOM_CLASH` | R3 | `{ locationId, dayOfWeek, classPeriodId, sectionId, label }` |
| `SECTION_CAPACITY_BELOW_ENROLLMENT` | R4 | `{ enrolled }` |
| `SECTION_OUTSIDE_SCHOOL_HOURS` | R7 | `{ dayOfWeek, classPeriodId }` |
| `SECTION_DUPLICATE_STAFF` | R10 | `{ staffId }` |
| `SECTION_REFERENCE_NOT_FOUND` | R12 | `{ field, id }` |
| `SECTION_HAS_ENROLLMENT` | close/delete | `{ enrolled }` |
| `SECTION_FIELD_LOCKED` | edit locks | `{ field, reason }` |

Warnings (R5, R8, R9) come back only from `/sections/check` with `severity: 'warning'`. They never block a save.

## Acceptance checks

Each one maps to a board on the canvas. "Now" means it passes on the design epic preview with today's backend; "Later" means it passes once Platform Core ships.

| # | Given / when | Then | When |
| --- | --- | --- | --- |
| A1 | A coordinator picks Science 7 for this year | The other Science 7 classrooms show, the identifier field suggests the next free letter, and the hint reads "Only Grade 7 students can join" | Now |
| A2 | They type an identifier already used this year | Inline error with the suggestion; Save stays off | Now (browser), Later (server, exact match) |
| A3 | They set capacity above the room's seats | Warning in the checks; the save confirmation asks them to acknowledge it | Now |
| A4 | They pick a teacher who already teaches in the chosen period | The cell is striped on the week grid and the checks name the other classroom | Now (single period), Later (by day) |
| A5 | They pick a room that is already booked | Same as A4, for the room | Now (single period), Later (by day) |
| A6 | They place fewer meetings than the course's periods per week | The counter reads "4 of 6 placed" and a warning shows | Now |
| A7 | They add the teacher of record again as a co-teacher | Blocked with "already the teacher of record" | Now |
| A8 | They save with several meetings placed | The first meeting saves; the rest show the "waiting on the backend" notice | Now; all meetings save Later |
| A9 | They open edit on a classroom with attendance | Course, year and identifier show locks with reasons | Course/year Now; identifier Later |
| A10 | They change the teacher from a date | Notice now; later the old teacher's record ends and attendance history stays with them | Later |
| A11 | They try to close a classroom with students | Blocked with the count and a link to the roster | Later |
| A12 | They leave with unsaved changes | Asked to discard | Now |
| A13 | Keyboard and screen reader | Every step, chip and grid cell is reachable and named; text contrast at least 4.5:1, borders at least 3:1 | Now |

Phone layouts are out of scope; the mobile sprint covers them.

## Decisions (agreed 17 Nov 2026)

1. **Session:** a full-year course is offered in the year's whole session; a term course in that term. The course offering follows from that.
2. **Learning environment and teaching language:** added to step 2, environment defaulting to Classroom, language optional. The language maps to Ed-Fi InstructionLanguage; Ed-Fi's MediumOfInstruction means face-to-face or online, not English or Nepali medium (corrected 17 Nov during C3).
3. **Teacher load (R9):** warn at 30 periods a week; never blocks. A per-school limit can come later.
4. **Room seats (R5):** warn only.
5. **Identifiers across years:** allowed; uniqueness is per course and session.
6. **Changing a teacher mid-year:** anyone who can edit classrooms, with the effective date recorded.
7. **Old single-period classrooms:** read as that period on every school day; no data rewrite.
