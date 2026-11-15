# Plan — Grade-scoped bulk "Add Students to Section"

Pilot feedback (verbatim): *"While adding students in class have to add every
student searching one by one and also showing students that are already added,
if there be filter by class then it will be easy and can add all the student at
one time."*

Scope: this feedback only. A broader rostering/section EPIC follows separately.

## 1. Current behaviour (traced on `main`)

Route trace: `/academics/classrooms/:sectionId?tab=people` →
`apps/shell/src/router.tsx` (academics remote) → `apps/academics/src/router.tsx`
→ `routes/classrooms/$sectionId.tsx` (`activeTab === 'people'`) →
`<SectionRoster section>` → `<StudentSelector>` (`components/common/StudentSelector.tsx`).

| Area | What happens today | Effect on the operator |
|---|---|---|
| Candidate list | `useStudents({ status:'active', limit:50 })` — **school-wide**, first page only, no "load more" | Grade 4 Social Studies shows Grade 7, ECD, Grade 2…; students past row 50 are reachable only by search |
| Grade link | Section → `courseId` → `Course.gradeLevels` exists in the data model but is never used | No "filter by class" |
| Already-added | Current roster is excluded client-side; students rostered into a **sibling section of the same course** (4A vs 4B) are shown as normal | "Showing students that are already added" — and "add all of Grade 4" would double-roster 4A students into 4B |
| Bulk add | Multi-select exists but no "select all"; enroll loops `useEnrollStudent` sequentially — one toast per student, first failure aborts the rest, no progress | Slow, noisy, partial failures unclear |

Backend (`edforge` main, academics service), relevant facts:

- `POST /academics/sections/:id/students` is single-student; it runs a DDB
  transaction (insert `SectionEnrollment` + `currentEnrollment+1` guarded by
  `currentEnrollment < maxEnrollment`). Concurrent calls on one section contend
  on the section item → enrolls **must stay sequential** from the client.
- It rejects students without an active annual enrollment
  (Ed-Fi `StudentSchoolAssociation`) in the section's school + academic year.
- `GET /academics/students?gradeLevel=&status=` filters `currentGradeLevel`
  via a DDB FilterExpression (the whole school partition is read regardless;
  the filter only trims the payload). `limit` is unbounded (`clampLimit`).
- Grade vocabulary is shared: `Course.gradeLevels` and
  `Student.currentGradeLevel` both use the `GRADE_LEVEL_OPTIONS` codes
  (`ECD`, `NUR`, `LKG`, `1`…`12`).
- `GET /academics/sections?courseId=&academicYearId=` lists sibling sections;
  `GET /academics/sections/:id/students` returns each roster.

## 2. Decision: frontend-only change

Every API needed already exists on `main`. No backend change, no API-B spec
change, no shared-types bump, no deploy ladder — ships with the MFE.

Deferred to the EPIC (explicitly out of scope here):
- Bulk enroll endpoint (`POST /sections/:id/students:batch`, one transaction
  for N rows + counter += N).
- Server-side "eligible students for section" endpoint joining
  `StudentSchoolAssociation(year, grade)` − roster − sibling rosters.
- Enforcing "one section per course per year" on the backend.
- Moving a student between sibling sections.

## 3. Design

### 3.1 Data (new hook `useSectionEnrollmentCandidates` in `hooks/useSections.ts`)

**Eligibility source = the section year's `StudentSchoolAssociation`**, not
`Student.currentGradeLevel` (review #1: creating next year's enrollment
overwrites `currentGradeLevel`, so a current-year section would lose its
cohort). This is the exact record the backend enroll gate checks.

1. **Course grades** — `useCourse({ courseId, schoolId })` → `gradeLevels`,
   sorted with `sortGradeCodes`.
2. **Year enrollments** — page `GET /schools/:schoolId/years/:academicYearId/enrollments`
   (`limit=500`) to the end (cap 20 pages → `truncated`). Keep rows whose
   status is `enrolled | active | pending` and whose exit date is not past —
   the same rules as `section-enrollment.service.ts`.
3. **Display join** — page `GET /academics/students?schoolId` (`limit=500`)
   once and join by `studentId` for first/last name + student number
   (enrollment DTO has no `studentNumber`); fall back to `enrollment.studentName`.
4. One fetch per school-year; **grade filtering is client-side** (review #4:
   the server filter saves no reads). Distinct cache key
   `[...studentKeys.lists(), 'sectionCandidates', { schoolId, yearId }]`
   (review #3) so prefix invalidation still applies and the matrix page's
   infinite-query entries never collide.
5. **This section's roster** — existing `useSectionRoster`; the list renders
   only after it has loaded.
6. **Sibling sections** — only when `section.courseId` is set (review #2):
   `useSections({ courseId, academicYearId, isActive:true })` minus current →
   `useBulkSectionRosters` → `Map<studentId, sectionLabel>`.

Permissions: roles with `scheduling:edit` (Principal, VicePrincipal) all hold
`enrollment:view`; load errors render an inline error state.

### 3.2 UI (rewrite of `StudentSelector`; receives `section`)

- **Grade chips** (`aria-pressed` toggle buttons): one per course grade,
  default all course grades on, plus "All grades". No course / no grades, or
  no candidate matches the course grades → default "All grades" with a hint
  (review #10).
- **Search** — client-side over name + student number.
- **Select all** — real checkbox with `indeterminate`; selects visible,
  selectable rows capped at spots remaining; capped → notice.
- **Spots remaining** = `maxEnrollment − max(roster.totalCount, section.currentEnrollment)` (review #6).
- **Sibling-section students are disabled** with an "Already in {{section}}"
  badge (review #7: moving between sections is EPIC scope; double-rostering
  corrupts attendance/gradebook).
- Rows are labelled checkboxes; per-row errors tied via `aria-describedby`;
  progress text `aria-live="polite"`.

### 3.3 Bulk enroll

New `useBulkEnrollStudents()` mutation (in `hooks/useSections.ts`):

- Sequential `enrollStudentInSection` calls, not `useEnrollStudent` (it toasts per call).
- A capacity 400 stops the run; the rest are reported "not attempted" (review #6).
- `Modal onClose` is ignored while a run is in progress (review #8).
- Continue on error; collect `{ succeeded[], failed[{studentId, message}] }`.
  HTTP 409 "already enrolled" counts as success.
- Progress state → button reads "Enrolling 12 / 28…"; Cancel disabled while running.
- One summary toast: success ("28 students enrolled") or partial
  ("26 enrolled, 2 failed").
- Invalidate roster/detail/lists **once** at the end.
- On partial failure the modal stays open with only failed students selected,
  each showing its error inline (e.g. "no active enrollment for this academic
  year"); on full success the modal closes.
- The per-student `useEnrollStudent` stays unchanged for any other callers.

### 3.4 i18n

Move all selector strings to `academics.json` under
`tables.sectionRoster.selector.*` in **en** and **ne**.

## 4. Steps (sequential)

1. Branch from `origin/main` (session branch `claude/modest-curie-8j2nlf`, cut
   at main HEAD).
2. `useBulkEnrollStudents` + unit test (continue-on-error, 409-as-success,
   single invalidation).
3. Candidate hook (paged fetch, grade merge, sibling-section map) + unit test.
4. Rewrite `StudentSelector` (grade chips, select-all, sibling badge, progress,
   partial-failure state) and pass `section` from `SectionRoster`.
5. i18n keys en + ne.
6. Component test (vitest + MSW): defaults to course grade; hides roster;
   tags sibling-section students and excludes them from Select all; Select all
   respects capacity; partial failure keeps failed rows selected.
7. Gates: `pnpm turbo typecheck && pnpm turbo lint && pnpm vitest run`
   (+ e2e smoke if the environment allows).
8. Commit + push; PR on request.

## 5. Risks / notes

- **Cost.** Two school-partition reads (year enrollments + students), each
  2–3 requests at `limit=500` for a 1 000-student school, cached 2 min.
- **Teachers** lack `scheduling:edit`, so they cannot enroll today; unchanged.
- `listSections` is cached 300 s at the edge, so a sibling roster may be up to
  5 min stale. Acceptable.

## 6. Review log

Independent review (plan agent) — accepted: #1 year-scoped enrollment source,
#2 skip siblings without courseId, #3 distinct cache key, #4 single fetch +
client grade filter, #6 capacity math + stop on capacity error, #7 disable
sibling rows, #8 guard close during run, #9 bypass toasting hook, #10 grade
fallback, a11y notes. Deferred: matrix page partial-apply bug
(`routes/rostering/index.tsx`) → EPIC.
- **Throughput.** 30 sequential enrolls ≈ 8–12 s with visible progress. The
  batch endpoint in the EPIC removes this.
