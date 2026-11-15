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

### 3.1 Data (new hook `useSectionEnrollmentCandidates`, in `hooks/useSections.ts` or a sibling file)

Inputs: `section`, `schoolId`, `gradeFilter: string[] | null` (null = all grades), `enabled`.

1. **Course grades** — `useCourse({ courseId: section.courseId })` →
   `gradeLevels`, sorted with `sortGradeCodes`.
2. **Candidates** — `useQueries`, one query per selected grade (or one with no
   grade for "All grades"). Each `queryFn` pages through
   `getStudents({ schoolId, gradeLevel, status:'active', limit: 500 })` until
   `hasMore === false` (hard cap 20 pages; expose `truncated`). Query key lives
   under `studentKeys.lists()` so existing invalidations still apply. Results
   merged + de-duplicated by `studentId`.
3. **This section's roster** — existing `useSectionRoster` (already cached by
   `SectionRoster`). The list is not rendered until the roster has loaded, so
   already-enrolled students never flash in.
4. **Sibling sections** — `useSections({ courseId, academicYearId, isActive:true })`
   (minus the current section) → `useBulkSectionRosters(siblingIds)` →
   `Map<studentId, siblingSectionLabel>`. Typically 1–3 small requests.

Derived rows: `candidates − currentRoster`, each tagged
`{ inOtherSection?: string }`; sorted by last name, first name.

### 3.2 UI (rewrite of `StudentSelector`, same props + `section`)

- **Grade filter** (segmented chips / select) above the search box:
  - one chip per course grade (default: all course grades selected);
  - "All grades" escape hatch (multi-grade / combined classes, data fixes);
  - if the section has no course or the course has no grades → default "All grades".
- **Search** — client-side over the loaded cohort (name, student number); no
  extra requests per keystroke.
- **Select all** tri-state checkbox in the list header: selects every visible,
  selectable row that is **not** in a sibling section, capped at spots
  remaining; when capped, show "Selected first N — section has N spots".
- **Rows**: real `<input type="checkbox">` with label (keyboard + screen
  reader). Students in a sibling section show a badge
  "Already in {{section}}"; they are still individually selectable (backend
  allows it, legitimate edge cases exist) but excluded from Select all.
- **Header hint**: "Showing Grade 4 · 32 students not yet in this section".
- **Empty states** distinguish: no students in grade / all already enrolled /
  no search match / list truncated.

### 3.3 Bulk enroll

New `useBulkEnrollStudents()` mutation (in `hooks/useSections.ts`):

- Sequential `enrollStudentInSection` calls (see §1: section-item contention).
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

- **Grade source.** Filtering uses `Student.currentGradeLevel`. For a section in
  a *future* academic year (pre-planning before promotion) that may lag the
  year's `StudentSchoolAssociation.entryGradeLevel`; "All grades" covers it and
  the backend still rejects ineligible students with a clear reason shown inline.
- **Cost.** Grade-filtered and unfiltered reads cost the same server-side
  (FilterExpression); payload is what shrinks. A 1 000-student school is 2–3
  requests at `limit=500`, cached 2 min.
- **Throughput.** 30 sequential enrolls ≈ 8–12 s with visible progress. The
  batch endpoint in the EPIC removes this.
