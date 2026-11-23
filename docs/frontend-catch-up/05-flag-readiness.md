# 05 · Wave 1 flag readiness

Every Academics Wave 1 flag (`acad*`) is **off** in production. After the freeze they flip S1→S10, one sprint at a time, test tenant first, using the per-tenant key. **S9 (messaging) stays off.** Source: shoaibrain/edforge#1534 `docs/frontend-handoff/02-academics-wave-1.md` §1.

A flag flips only after the screens it affects handle the new behaviour. The frontend cannot read flags, and adding a read would be a backend change. So:

- **Refusal flags** (`refusal` below) need no gate. The screen sends a correct payload and handles the new code in both states.
- **Feature flags** whose control would be wrong while the flag is off (Close, archive, roll numbers…) are gated by the **frontend allowlist**:
  - `packages/config/src/acad-flags.ts` → `useAcadFlag(name)`;
  - each value is `'off'`, `'internal'` or `'all'`;
  - `'internal'` reads the tenant ids from the Vercel env `VITE_INTERNAL_TENANT_IDS`.
- **The flip order is backend first, then frontend.** After the backend flips a flag for the test tenant, the owner asks for a one-line PR (`off` → `internal`). After the soak, a second PR sets `internal` → `all`.
- **A `*_DISABLED` refusal** (409 or 404) still gets copy: "This isn't switched on for your school yet." That covers drift between the allowlist and the backend.

| Sprint | Flag | Kind | Frontend surfaces (`A` = `apps/academics/src`) | Must ship before the flip | Gate |
|---|---|---|---|---|---|
| S1 | acadStrictDtos | refusal | every academic write: policy, grades, attendance, classwork, sections, courses | Send only schema fields. Show `UNKNOWN_FIELDS` `meta.fields[]` | none |
| S1 | acadSectionWriteScope | refusal | classwork, attendance (`?tab=progress&mode=attendance`) | Hide write controls outside the user's classroom scope. Handle 403 `SECTION_OUT_OF_SCOPE` | none |
| S1 | acadPrePrimaryUnjudged | feature | gradebook, grade overview | Show pre-primary as "not judged", not as a fail (waits on ACAD-REVIEW-8) | allowlist |
| S2 | acadCourseRules | refusal | `A/components/curriculum/course-page/CourseFormPage.tsx` | Call `POST /courses/validate` and `GET /courses/code-availability` as the form fills (replace the stubs at `:201–206`). Show `errors[]` and `warnings[]` by `field` | none |
| S2 | acadEnrollGradeCheck | refusal | `AddStudentsWorkspace.tsx`, `AddToSectionModal.tsx` | Filter the picker by grade through `GET /sections/:id/eligible-students`. Handle `SECTION_STUDENT_GRADE_NOT_IN_COURSE` | none |
| S2 | acadGradeBandOverlap (identity) | refusal | shell school grade levels | A confirm step that resends `PATCH /schools/:id/grade-levels` with `confirmBandOverlap:true`. Edit grades through `/grade-levels` only | none |
| S2 | acadCourseArchive | feature, **irreversible** | `CoursesTab.tsx` (the stub at `:177`), course detail | Archive and unarchive UI; an archived filter (`archived=true\|any`). Until on, never send `archived` | **allowlist** |
| S3 | acadSectionRules | refusal | `ClassroomFormPage.tsx` | Live `/sections/check`, `/availability`, `/identifier-availability` (replace the stubs at `:215`, `:421`); the new `meetings[]` and `staff[]` shape (stubs at `:349–351`) | none |
| S3 | acadEnrollRosterChecks | refusal | roster add, batch, move | Per-row reasons `SECTION_COURSE_ALREADY_TAKEN` and `SECTION_STUDENT_CLASH` (`meta.sectionId`, day and period). Wire move (the stub at `AddStudentsWorkspace.tsx:270`) and batch enroll | none |
| S3 | acadSectionClosedLock | refusal | Close (`ClassroomFormPage.tsx:920`, `ClassroomActionsMenu.tsx:60`, `CloseClassroomPage.tsx`) and every classroom write | Closed classrooms read-only, with a banner for `SECTION_CLOSED`. **Close stays hidden until this flag is on _and_ #1532 is fixed.** Reopen does not restore memberships: say so in the confirm | **allowlist** (Close button) |
| S4 | acadSectionStaffWrite | feature-ish | marks, classwork, attendance for classroom staff | Show write controls to the classroom's staff. Handle 403 `GRADE_OTHER_SECTION` and `SECTION_STUDENT_NOT_ENROLLED`. Waits on the Teacher/VP default (#1476) | allowlist |
| S4 | acadTermCourseLock | refusal | gradebook, `FinalizeStep`, classwork | Lock columns after finalize. "Unfinalize" calls `POST /grades/unfinalize/bulk`. Handle `TERM_FINALIZED` and `COURSE_ARCHIVED`. #1532 first | none (Unfinalize is live) |
| S4 | acadRederiveLetters | rewrite, irreversible | `PolicyEditor.tsx` | Warn on a policy save that letters will be re-derived | allowlist (warning copy) |
| S5 | acadRollNumbers | feature | classroom People tab | Roll editor: `PUT /sections/:id/roll-numbers`, at most 98 per request. Handle `ROLL_NUMBERS_DISABLED` | allowlist |
| S5 | acadExitReasonCatalog | refusal, **held at warn** | withdraw, transfer and no-show dialogs | Pick the exit type from the catalog, not free text | none |
| S5 | acadTestRecords | feature, **held off** | student detail | Mark as a test record. Handle `TEST_RECORDS_DISABLED`. Unmark is always allowed | allowlist |
| S5 | acadStudentMerge | feature | duplicates, student detail | Merge with a mandatory dry-run preview first (permanent). Handle `STUDENT_MERGE_DISABLED` | allowlist |
| S6 | acadSharedContacts | feature | guardians | Link shared contacts. Handle `SHARED_CONTACTS_DISABLED` (waits on Platform Core guardian sign-off) | allowlist |
| S6 | acadImportRepeatedRows | refusal | `ImportStudentsPage.tsx` (stubs at `:231`, `:248`) | Show `rows[].outcome='fix'` with `repeated_in_file`. Wire the import dry run | none |
| S6 | acadImportReturningMatch | feature | import | Show `returning_student` and `ambiguous_match` | none (display only) |
| S7 | acadExamScoreEnrollment | refusal | exam scores | Score only enrollments from the exam's school and year. Handle `EXAM_SCORE_ENROLLMENT_NOT_FOUND` | none |
| S7 | acadRegisterSections | feature | `ClassroomFormPage.tsx`, attendance overview | A `keepsDailyRegister` toggle; "expected" and `missingClassroomDays` | allowlist |
| S8 | acadStandards / acadStandardIds | feature / refusal | `StandardsTab.tsx` (stub at `:25`), course form | Frameworks and alignment; the course form uses `learningStandardIds`. Handle `STANDARDS_DISABLED` and `COURSE_STANDARDS_COPIED` | allowlist |
| S8 | acadClassworkSchedule / acadClassworkAttachments | feature | `ClassworkEditor` | `scheduledAt`; attachments (presigned upload, then complete) | allowlist |
| S8 | acadTransferCertificate / acadStudentDocuments | feature | exit dialogs, student detail | TC fields; documents (presigned upload) | allowlist |
| S9 | acadStaffMessages / acadAbsenceTexts | **parked** | `POST /messages` stubs | **Do not build** | — |
| S10 | acadAuditCoverage | feature | academics audit view | Nothing; the audit gets more rows | none |

## Holds

| Hold | Lifts when |
|---|---|
| `acadSectionClosedLock`, `acadTermCourseLock` | #1532 is fixed (`grades/record` accepts a classroom that doesn't exist, which bypasses both locks) |
| `acadExitReasonCatalog` (≤ warn), `acadTestRecords` (off) | `analytics-stack` deploys with `61053c59` |
| `acadSectionStaffWrite` | Platform Core gives Teacher/VP `grades:create` (#1476) |
| `acadCourseArchive` | Never turn it off after `on`: archived courses stay archived |

## shared-types

The Wave 1 types ship in `@aibrains/shared-types` **0.106.0**, which is built but **not published**. Ask the owner to publish it before the first P2 (S1) PR, then pin `^0.106.0` in the same files as P0-1.
