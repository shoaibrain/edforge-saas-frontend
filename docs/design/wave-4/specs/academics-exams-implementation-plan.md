# Academics exams, course detail and overview: implementation plan

2026-11-28 · for the owner-approved canvas `docs/design/wave-4/academics-exams/` (v3)

This plan turns the six artboards into the tenant frontend. It has three jobs: review the approved design against the code and backend as they are today, say exactly how each region is built and where each figure comes from, and order the work into small PRs. Backend truth was read from `edforge/` (shared-types schemas, the academics service, the result-batch Lambda, `tenant-api-prod.json`, the identity role defaults). Where the canvas asks for something the backend cannot do yet, this plan names the ask, what the UI does until it lands, and whether EdForge HQ has to decide something first.

Routes covered (all inside the academics remote, `basepath: '/academics'`):

| Artboard | URL | Shell → remote trace | Today renders |
| --- | --- | --- | --- |
| Main | `/academics/exams` | `apps/shell/src/router.tsx` `academicsRoute` (`/academics/$`) → `apps/academics/src/router.tsx` `examsRoute` | `routes/exams/index.tsx` `ExamsModule` → `ExamSummary` + `ExamTable` + `ExamDrawer` + `BulkExamStatusDrawer` |
| ExamForm | `/academics/exams/new` | new `examCreateRoute` | nothing (create is `ExamDrawer`) |
| ExamEdit | `/academics/exams/:examId/edit` | new `examEditRoute` | nothing (edit is `ExamDrawer` opened from detail) |
| ExamDetail | `/academics/exams/:examId` | `examDetailRoute` | `routes/exams/$examId.tsx` `ExamDetailModule` → tabs overview/subjects/scores, `ResultCardsDrawer`, `ExamDrawer` |
| CourseDetail | `/academics/curriculum/:courseId` | `courseDetailRoute` (`?tab=overview|sections|standards`) | `routes/curriculum/$courseId.tsx` `CourseDetailPage` → `OverviewTab`, `SectionsTab`, placeholder `StandardsTab()` (line 545) |
| Overview | `/academics` | `indexRoute` | `routes/overview.tsx` → `AcademicsFilterRow` + `StatBand` + `WidgetGrid` |

---

## 1. Design review

Ranked by what breaks if we ship the canvas literally. "Plan" means this document resolves it; "HQ" means EdForge HQ (backend owners) must change or decide something; "Owner" means a product call for the school-facing owner.

### Blockers

| # | Finding (artboard · element) | Why it matters | Resolution |
| --- | --- | --- | --- |
| R1 | **No school role can open Exams.** Main and ExamDetail have a Principal/Teacher switch, but every exams route checks `exams:*` and every card route `result-cards:*` (`exams.controller.ts`, `result-cards.controller.ts`), and `DEFAULT_ROLE_PERMISSIONS` (identity `role-assignment.entity.ts`) grants neither to Principal, VicePrincipal or Teacher. Today only TenantAdmin (full access) gets past the list call; everyone else sees the existing refusal state. The frontend checks `assessments:edit`, which Teacher holds, so a teacher who could read would see buttons that 403. | The whole module is TenantAdmin-only in production. | Plan: the UI gates on new `exams`, `exam-scores`, `result-cards` resources decided by the server (§6), so nothing that 403s is ever offered. HQ: B1 is a launch prerequisite. |
| R2 | **Optional subjects make students fail.** ExamForm · Papers adds "Opt. Mathematics" for Grades 9 and 10; ExamDetail · Result cards lists it for every student. The result Lambda builds one course score per paper for **every** active enrolment in the exam's grades (`aggregateTermResults` loops all `examCourses` per enrolment), so a Grade 9 student who does not take Opt. Mathematics gets NG and, under the target rule (B14), an overall NG. CourseDetail · Classes says "only students in a section are on its mark sheet", which contradicts the Lambda. | Wrong results for most PABSON secondary students (optional subjects are normal in Grades 9–10). Referential integrity: a result should only exist where a `StudentSectionAssociation` to a section of that course exists. | HQ: new ask **B23** (paper population = students associated with a section of the course; "not taking" is not "absent"). Plan: the mark sheet shows "Not taking" rows greyed when a section map exists, and the Publish sheet warns while B23 is open (§5.3). Owner/HQ decision D3. |
| R3 | **"Save marks" duplicates existing marks.** ExamDetail · Marks saves all dirty cells. The current `ExamScoresTab` sends edited existing marks through `POST /scores/bulk`, which writes a new row with a fresh UUID under `attribute_not_exists(entityKey)` (`exam-scores.service.ts` ~L530), so a corrected mark becomes a second row. Aggregation indexes by enrolment and keeps one arbitrarily. | Live data-integrity bug, not only a design gap. | Plan: ticket E0b (hotfix) sends new marks by bulk and changed marks by `PATCH /scores/:scoreId`. A changed split-paper mark cannot be saved (PATCH has no `componentScores`) and is locked with copy until B10. HQ: B10 plus a dedupe of existing duplicates. |
| R4 | **Publishing does not publish cards.** ExamDetail · hero primary "Publish exam and 32 result cards" and its sheet promise families see everything at once. The backend only flips the exam; cards publish one at a time (`PATCH /result-cards/:id/publish`). | Families see nothing, or an exam marked published with draft cards. | Plan: interim client publish (cards first, exam last, resumable, §5.3.6). HQ: B3; decision D4 on whether the interim loop is acceptable. |

### Major

| # | Finding | Resolution |
| --- | --- | --- |
| R5 | ExamDetail · Result cards shows the target NEB/CEHRD behaviour (NG overall, GPA withheld, "Rank in grade", NG unranked). The backend computes `overallGrade` from the overall %, counts NG as 0 GPA points, ranks across all grades and ranks NG students (`term-aggregation.ts` `applyCohortStats`). PABSON `letterGrades` also carry D+ 35, D 20–34.99, E 0–19.99, which is the older SEE table, not NEB 2078 (D 35–39, NG below 35). | Plan: the UI shows server values only, never recomputes grades; adds an NG callout from `courseScores[].isTerminalFail/notGraded`; labels the rank column "Position (all grades)" on multi-grade exams until B15. HQ: B13–B15 and confirm the archetype letter table (D5). |
| R6 | Main · Marks column, "Marks coming in", subject counts, "cards to publish", "draft with no subjects"; Overview pipeline lines. `ExamResponseDto` carries none of these; `totalMaxMarks` exists on the entity but nothing maintains it. | HQ: new **B22** (year summary per exam). Plan: bounded per-row reads for subjects and draft-card counts; Marks column hidden until B22 (§5.1). |
| R7 | ExamDetail · Result cards pager "1 2 3" and "Sort: Rank in grade" assume offset paging and server sort. `GET /result-cards` is cursor-only, max 100, no sort. | Plan: Prev/Next pager over a cursor stack; client sort only when the whole set is loaded (cap 500); HQ: cursor + sort in B17. |
| R8 | ExamDetail · Marks "Sat the paper" radiogroup (Present/Absent/Exempt) and the Absent/Below-pass chips. No attendance field exists; absence is "no row"; a row cannot be deleted. | Plan: hide the attendance column until B9; key line explains blank = NG; Absent chip becomes "Not marked". HQ: B9, B10. |
| R9 | ExamForm · "Grading policy" is a select. There is no `Exam.gradingPolicyId`; the Lambda reads the school default at generation time. | Plan: a locked value naming the school default, plus an early readiness rule "No default grading policy" so the Send-up failure in the canvas cannot happen silently. HQ: B16 (D6). |
| R10 | ExamDetail · Result cards "Try again" and the 10-minute retry. No regenerate route; close is terminal and fire-and-forget. | Plan: button calls `backendPending` (every click). HQ: B4 is urgent because a failed generation strands the exam. |
| R11 | ExamForm (edit) · "Delete this exam" allowed while Scheduled "and has no marks". Backend deletes in any status and keeps scores and cards (B6); scores can be written while Scheduled (B7). | Plan: offer delete only for Draft, or Scheduled with zero scores (one `GET /scores?limit=1` probe). |
| R12 | ExamDetail · Marks "Your subjects… others are read only" for Teacher. The server lets any `exams:update` holder write any paper. | Plan: client gating from the teacher's sections (cosmetic, said so in code). HQ: scoped `exam-scores:enter` in B1. |
| R13 | ExamDetail · Result cards locks "Class teacher's remark" for Teachers (`cardLocked = published || teacher`). The field is the class teacher's job. | Owner/HQ D7: grant `result-cards:update` (remark only) to the class teacher of the student's section. Plan builds it behind the permission so either answer works. |
| R14 | ExamForm · one paper per course and "one Final per grade a year" are copy only. The backend accepts duplicate papers and any number of Finals. | HQ: new **B25**, **B26**. Plan: client rules (course already added is not offered; a second Final for a grade is a warning). |
| R15 | Main · TermStrip is drawn for exactly four terms with fixed month ranges. Grading periods are per school (2–4). | Plan: reuse `MonthStrip` with a column count from the periods; ranges from `startDate/endDate`. |

### Minor

| # | Finding | Resolution |
| --- | --- | --- |
| R16 | B20 (labels keyed from→to) and B12 (credit hours from `course.credits`) are frontend work, not backend asks. | Plan: done in E0/E3; B12 kept as a server default. |
| R17 | ExamForm · pass-mark inputs have no handler; defaults are 36% while the backend default is 32 and the PABSON promotion default is 35%. | Plan: editable, default from archetype `promotionDefaults.passingThresholdPct`; HQ D8 confirms the per-part rule. |
| R18 | Every artboard hardcodes a 2083 BS month table and letter thresholds in script. | Plan: dates through `@edforge/date-utils` (wraps `@aibrains/shared-types`), grades only from the server. No second converter. |
| R19 | ExamForm · IEMIS code on hover (`title`). Not reachable by touch or keyboard. | Plan: `Tooltip` on focus + hover and the code in `aria-describedby`. |
| R20 | ExamForm · type list misses `monthly_test` (in `examPatternKeySchema`); "PABSON exam pattern" is literal. When the archetype cannot be read the server returns the full enum with `archetype: null`. | Plan: labels for all six keys; pattern label from the response; null archetype says "All exam types". |
| R21 | Overview · "4 teachers still marking" needs per-teacher progress. | Plan: clause omitted until B17 + section map. |
| R22 | Overview canvas drops the Enrolment-by-grade and Staff-roster widgets and the date filters (which never reached the query: `useAcademicsOverviewV2` ignores `from/to`). | Plan: follow the canvas. Owner D9 confirms the two widgets go. |
| R23 | CourseDetail · banner is fixed violet; "Happening now" and "In exams this year" need exams by course (B21). | Plan: tint from the course's subject hue (`course-hue.ts`) so tiles and banner agree; exams-by-course interim from the year's exam papers (§5.4). |
| R24 | Main · `fx-strip` buttons use `aria-current="true"`; Exam detail tabs share one `aria-controls="panel"`. | Plan: `MonthStrip` is already a radiogroup; tabs get one panel id per tab. |
| R25 | ExamForm · "Save and schedule" is disabled without saying why; "Copy from First Terminal Exam" does not say how the source is chosen. | Plan: disabled state points at the failing rule; source rule in §5.2. |
| R26 | Result cards · Conduct is free text; the backend requires `min(1)` so it cannot be cleared. | Plan: Save sends only changed, non-empty fields. |
| R27 | Grading period already carries `examStartDate/examEndDate`; the canvas makes users type dates. | Plan: prefill dates from the term's exam window (delight, fewer errors). |

Summary: the plan resolves R3 (hotfix), R5–R9, R11, R12, R15–R27 on the frontend. R1, R2, R4, R10, R13, R14 need HQ; the UI is built so each lands without a frontend rewrite.

---

## 2. Rules every ticket follows

1. **Route → component.** Every PR description includes the trace table above for its URL and names the JSX parent of each new component (CLAUDE.md). New routes are registered in `apps/academics/src/router.tsx`; `/exams/new` is a static route and outranks `/exams/$examId`.
2. **Server decides; the UI never offers a 403.** Gates use `usePermission(action, resource, schoolId)` on resources listed in `SERVER_RULES` (§6). Lifecycle buttons also respect the state machine mirror in `schemas/exam-state-machine.ts`.
3. **One meaning per figure** (wave-3 rule). Every number below names its source in §4; nothing is computed twice.
4. **No draining of large lists.** The browser never pages a school's whole enrolment. Rosters are read a grade page at a time; result cards are drained only up to 500 (5 × 100) and switch to paged mode beyond.
5. **Backend gaps are visible and honest.** A planned control whose endpoint is missing calls `backendPending` from `apps/academics/src/lib/backend-pending.ts` (the instance already exists; this plan extends its `PendingEndpoint` union). A control that would mislead (it looks like a choice, or the user did not ask for anything) is hidden or shown locked with plain copy instead. Each case is listed in §8.
6. **Archetype, not country.** Branch on `archetype` or on data (exam pattern, grading policy `schemeType`, workspace `calendarSystem`); never on `country === 'NPL'`.
7. **Dates.** ISO `YYYY-MM-DD` on the wire. Display BS first with AD beneath when the workspace calendar is `bikram_sambat`, AD only otherwise, through `formatSchoolDate`/`schoolDateRangeParts` and `BSDateInput` from `@edforge/date-utils`. "Today" is `schoolToday(timeZone)`.
8. **Copy.** All strings in `packages/i18n/src/locales/{en,ne}/academics.json`; `locale-parity`, `interpolation-parity` and `no-legacy-plural-keys` tests must pass (use `_one/_other`). Nepali strings are drafted in the PR and reviewed by the owner before the flag goes to `all`.
9. **Dusk.** Only theme tokens (`--crayon-*`, `--background-*`, `--text-*`, `--border-*`, `--action-*`, `--state-*`). No raw Tailwind palette colours (the current `EXAM_STATUS_META` uses `amber-*`; it is deleted). Each new component gets a Dusk story in the visual-regression spec.

---

## 3. Components: canvas class → @edforge/ui

### 3.1 Reused as is

| Canvas | Component | File |
| --- | --- | --- |
| `fx-pulse`, `fx-pulse__head`, `fx-pulse__grid`, `fx-sec`, `fx-eyebrow`, `fx-big`, `fx-line` | `PulseBand` (`label`, `head`, `lead`), `PulseSection` (`tone`, `label`, `value`, `unit`, `caption`, `action`) | `packages/ui/src/components/page-kit/Pulse.tsx` |
| `fx-flag--*`, `fx-hint` | `Flag` (`tone`, `count`, `label`, `pressed`, `onClick`) | same |
| `fx-stack` | `StackBar` (extended tones, §3.2) | same |
| `fx-search` | `SearchPill` | `page-kit/SearchPill.tsx` |
| `fx-pill`, `fx-pill--on` | `PillSelect` (`active` → gold) | `page-kit/PillSelect.tsx` |
| `fx-segm` | `SegmentedControl` | `components/Tabs.tsx` |
| `fx-strip` (TermStrip) | `MonthStrip` + `MonthStripKey` (extended, §3.2) | `page-kit/MonthStrip.tsx` |
| `fx-tfoot`, `fx-pager` | `Pager` | `page-kit/Pager.tsx` |
| `fx-ql*` | `QuickLookPanel`, `QuickLookBlock`, `QuickLookLine` | `page-kit/QuickLookPanel.tsx` |
| `fx-selbar` | `SelectionContextBar` inside the finance sticky wrapper | `header-zone/SelectionContextBar.tsx` |
| `fx-av`, `fx-who` | `Avatar` + name/sub line (as `InvoicesList`) | `components/Avatar.tsx` |
| `cv-tabs`, `cv-tab`, `cv-n` | `Tabs` (`TabItem.badge`) | `components/Tabs.tsx` |
| `cv-empty` | `EmptyState` | `components/states/EmptyState.tsx` |
| `ex-callout--warn/danger/info`, `ex-lock` | `InlineAlert` (`warning`, `danger`, `info`; lock = `info` with lock icon) | `components/states/InlineAlert.tsx` |
| `cf-layout`, `cf-col` | `GuidedFormLayout` | `components/guided-form/GuidedFormLayout.tsx` |
| `cf-sec`, `cf-num` (`--done`, `--err`) | `FormStep` (`number`, `title`, `description`, `state`) | `guided-form/FormStep.tsx` |
| `cf-options`, `cf-opt` | `OptionCardGroup` (radiogroup) | `guided-form/OptionCardGroup.tsx` |
| `cv-input--locked`, `cf-g--locked` | `LockedValue` (`label`, `value`, `reason`) | `guided-form/LockedValue.tsx` |
| `cf-sum`, `cf-sum__block`, `cf-preview` | `SummaryRail` (`preview`, `checks`, `changes`, `record`, `actions`, `footnote`) | `guided-form/SummaryRail.tsx` |
| `cf-rules`, `cf-rule--ok/todo/err` | `CheckList` | `guided-form/CheckList.tsx` |
| `cf-diff` | `ChangeDiff` | `guided-form/ChangeDiff.tsx` |
| `cf-map` | `SummaryRecord` | `guided-form/SummaryRail.tsx` |
| `ef-alert--danger` error list | `ErrorSummary` | `guided-form` |
| `cf-grades`, `cf-g` | `ChipMultiSelect` | `@edforge/ui` |
| `cv-input type=date` | `BSDateInput` (BS schools) / native date input | `@edforge/date-utils/components/BSDateInput.tsx` |
| `ex-toggle` | `Switch` | `components/forms/Switch.tsx` |
| `cv-drawer` (Align standards) | `Drawer` | `components/Drawer.tsx` |
| course standards picker | `CourseStandardsPicker` | `apps/academics/src/components/curriculum/course-page/CourseStandardsPicker.tsx` |
| result card print | `openReportCardPrint` | `apps/academics/src/components/exams/ReportCardPrint.tsx` (kept) |

### 3.2 Small extensions to existing page-kit parts

| Change | Why | File |
| --- | --- | --- |
| `MonthStrip`: accept any month count (grid columns from `months.length` instead of `grid-cols-12`) and `marks?: 'bars' \| 'ticks'` (`ticks` = one fixed tick per unit, 4 px for drafts) | TermStrip is the same control over 2–4 grading periods; the canvas draws one tick per exam coloured by status | `page-kit/MonthStrip.tsx` + test |
| `StackBar`: `StackPart.tone` also takes `PulseTone` (`blue`, `orange`, `teal`, `gold`, `violet`, `red`) | "In Term 3" stacks scheduled/in progress/closed in blue/orange/violet | `page-kit/Pulse.tsx` |

### 3.3 New shared components (page-kit)

Each one replaces markup that already exists inline in finance at least twice, or is needed by two or more academics pages in this wave.

| New | Canvas | Props | Justification | File |
| --- | --- | --- | --- | --- |
| `FilterChips` + `AlertChip` + `ChipsShowing` | `fx-chips`, `fx-chip`, `fx-chip--alert`, `fx-vsep`, `fx-showing` | `chips: {id,label,count,pressed}[]`, `onPick`, `label`; `AlertChip {label,count,pressed,onClick}` | Inline in `InvoicesToolbar`, `PaymentsList` toolbar, `AccountsList`; needed on Exams, Marks, Result cards, Learning goals | `page-kit/FilterChips.tsx` |
| `ListKey` | `fx-key`, `fx-key__bar`, "Dates in BS, AD beneath" | `items: ReactNode[]`, `end?: ReactNode` | Inline in three finance toolbars; four academics tables | `page-kit/ListKey.tsx` |
| `BandAction` | `fx-btn`, `fx-btn--blue/gold/primary`, `fx-btn__ic` | `tone: PulseTone \| 'primary'`, `icon`, `children`, `href?`, `onClick?`, `busy?` | `ACT`/`TILE` constants copied in `InvoicesBand`, `PaymentsBand`, `AccountsBand` | `page-kit/BandAction.tsx` |
| `MoreMenu` | `ex-menu`, `ex-menu__danger`, ⋯ button | `label`, `items: {label, onSelect, danger?, disabled?, disabledReason?, href?}[]` | Promote `apps/finance/src/components/shared/ActionsMenu.tsx` (adds `role="menu"`, arrow-key roving focus, disabled reason as `aria-describedby`); also replaces `ActionsDropdown` in `$courseId.tsx` and `ClassroomActionsMenu` later | `page-kit/MoreMenu.tsx`; finance re-exports |
| `ConfirmSheet` | `ap-sheet`, `ex-checks`, `ex-check--ok/warn/todo/block` | `open`, `title`, `body`, `checks?: CheckItem[]`, `confirmLabel`, `tone?: 'primary' \| 'danger'`, `busy?`, `progress?`, `onConfirm`, `onCancel` | Centred `alertdialog` used by every lifecycle step, delete exam, publish, remove paper, discard form; built on `Modal`, renders `CheckList` | `page-kit/ConfirmSheet.tsx` |
| `PageHero` | `ap-hero`, `ap-title`, `ap-sub`, `ap-state`, `ap-progress`, `ap-seg--done/now`, `ap-step`, `ap-cta` | `title`, `subtitle`, `state?: {chip, sentence}`, `steps?: {count, current, label}`, `primary?: {label, onClick, disabled, reason}`, `secondary?: ReactNode`, `menu?: ReactNode` | Exam detail and Overview greeting; a calm detail header finance's invoice/account pages can adopt | `page-kit/PageHero.tsx` |
| `MeterLine` | `fx-mini`, `fx-progress` | `label`, `parts: StackPart[]`, `value: ReactNode`, `ariaLabel` | Exams band "Marks coming in", Exam overview "Marks by subject", quick look, Overview pipeline | `page-kit/MeterLine.tsx` |
| `TodoCards` | `gc-now`, `gc-card` | `items: {id, tone, title, body, cta, href?, onClick?}[]`, `label` | Overview "To do today" and CourseDetail "Happening now" | `page-kit/TodoCards.tsx` |
| `FactsLine` | `gc-facts` | `items: {value?: ReactNode, label: ReactNode}[]`, `label` | Overview and CourseDetail | `page-kit/FactsLine.tsx` |

Not shared (one caller each, kept in the app): `CourseBanner` (`gc-banner`), `ExamPipeline` (`ex-pipe`), `MarkCell` (`ex-mark`), the attendance radiogroup (`ex-att`, after B9).

Status chips (`fx-st--*`) reuse `StatusPill` only if it accepts crayon tones; otherwise a one-line `ExamStatusChip` in `apps/academics/src/components/exams/ExamStatusChip.tsx` reading `EXAM_STATUS_TONE` (§4.2): draft → `background-tertiary`, scheduled → blue, in_progress → orange, closed → violet, published → teal. Status words come from `examModule.status.*` ("In progress", sentence case; fixes "In Progress").

---

## 4. Data layer

### 4.1 Hooks and services (apps/academics/src)

| Need | Source | Change |
| --- | --- | --- |
| Year exams | `useExams({schoolId, academicYearId, limit: 100})` → `GET /academics/exams` | Follow `lastEvaluatedKey` (a year has tens of exams, so draining exams is fine; cap 5 pages) |
| One exam | `useExam` (polls 5 s while `resultGenerationStatus === 'pending'`) | keep |
| Exam pattern + archetype | `useExamPattern` → `GET /academics/exams/exam-pattern` | keep; gated on `exams:view` |
| Terms | `useGradingPeriods` → `GradingPeriodResponseDto {periodId, name, sequence, startDate, endDate, examStartDate?, examEndDate?}` | sort by `sequence` |
| Papers | `useExamCourses(examId)` | add `useCreateExamCourse`, `useUpdateExamCourse`, `useDeleteExamCourse`; `useExamCoursesMany(examIds)` via `useQueries` for the visible list page |
| Marks | `useExamScores(examId, {examCourseId, limit: 250})` | add `useSaveMarks` (bulk for new, PATCH for changed) |
| Enrolment counts | `getEnrollmentSummary` → `byGradeLevel` | new `useEnrollmentSummary` |
| Roster page | `getEnrollments(schoolId, yearId, {gradeLevel, search, limit: 50, cursor})` | new `useExamRosterPage` (one grade, one page) |
| Teacher's sections | `getOwnStaffId` + `useSections({courseId})` + `teachesHere` | new `useMyExamCourseIds(exam)` |
| Grading policy | `useGradingPolicies(schoolId)` → `isDefault`, `schemeType`, `divisions`, `letterGrades` | `useDefaultGradingPolicy` selector |
| Result cards | `useResultCards({examId, schoolId, status?, limit, cursor})` | new `useResultCardsPage` (cursor stack) and `useAllResultCards` (≤ 500) |
| Card writes | conduct / remark / publish hooks | keep |
| Delete exam | none | add `deleteExam(examId, schoolId)` → `DELETE /academics/exams/{examId}?schoolId=` + `useDeleteExam` |
| Course coverage | `getStandardsCoverage(schoolId, yearId)` | add optional `courseId` (the server already filters by `query.courseId`) |
| Exam history | none | interim from DTO `createdAt/createdBy/updatedAt/updatedBy`; names via `useSchoolStaff` user-id map, unknown → "a staff member" (never a raw id) |

### 4.2 Pure functions (each with a vitest file next to it)

| File | Functions | Used by |
| --- | --- | --- |
| `lib/exams/status.ts` | `EXAM_STATUS_TONE`, `stepOf(status)`, `transitionCopyKey(from, to)` (B20), `heroSentence(exam, ctx)` → `{key, values}` | all exam pages |
| `lib/exams/search.ts` | `validateExamsSearch`, `validateExamDetailSearch`, `withPageReset` (pattern of `apps/finance/src/lib/finance/search.ts`) | routes |
| `lib/exams/list-view.ts` | `buildExamsView({exams, terms, papersByExam, draftCardsByExam, search, today})` → `{rows, chips, flags, strip, termSection, showing}`; `examFlags(exam, ctx)` → `live \| failed \| ready \| empty` | Exams list |
| `lib/exams/dates.ts` | `examDateLines(exam, calendar, lang)` → `{primary, secondary}`; `whenNote(exam, today)` → `endsToday \| inDays(n) \| null`; `insideTerm(start, end, period)`; `findOverlaps(draft, exams)` | list, form, hero |
| `lib/exams/grades.ts` | `examGradeGroups(codes, archetype)` → groups `pre`, `1–5`, `6–8`, `9+` (reuses `gradeBand` from `lib/school/curriculum.ts`); `gradeListLabel(codes)` ("1–10", "9, 10"); `reportedAs(code, archetype)` via `schoolGradeToCanonical` and `getArchetypeDefaults(a).complianceForms` | form, list, hero |
| `lib/exams/name.ts` | `suggestExamName({type, term, yearLabel, existing})` (ordinal from the term's sequence for Terminal; never repeats an existing name) | form |
| `lib/exams/papers.ts` | `eligibleCourses(courses, grades, papers)`; `paperDraftFromCourse(course, archetype)` (credit hours = `course.credits`, B12); `splitDefaults(full, passPct)`; `paperErrors(paper)`; `gradeCoverage(papers, grades, courses)`; `diffPapers(saved, draft)` → `{create, update, remove, recreate}`; `pickCopySource(exams, grades)` | form |
| `lib/exams/readiness.ts` | `formRules(draft, ctx)`; `scheduleChecks`, `startChecks`, `closeChecks`, `publishChecks` → `CheckItem[]` + `blockedReason` | form rail, hero, sheet |
| `lib/exams/marks.ts` | `markRowState(row, paper)` → `notMarked \| passed \| belowPart \| invalid`; `markSheetDiff(edits, saved, paper)` → `{creates, patches, blocked}`; `subjectProgress(scores, expected)` (distinct `enrollmentId`, so legacy duplicates do not inflate) | Marks tab, overview tab |
| `lib/exams/cards.ts` | `cardStats(cards, scheme)` → `{gradedAll, withNg, avgGpa, avgPct, noRemark}` or `null` when the set is incomplete; `cardHeadline(card, scheme)`; `ngSubjects(card)`; `cardLines(card)` | Result cards tab |
| `lib/exams/abilities.ts` | `examAbilities({can, status, mine})` → `{create, edit, transition, delete, enterMarks(courseId), editCards, publish}` | every exam page |
| `lib/overview/todo.ts` | `buildTodoFeed({attendance, exams, draftCards, atRisk, today})` ordered by urgency, max 6 | Overview |
| `lib/curriculum/learning-goals.ts` | `goalGroups(catalogue, alignedIds, coverageRow, filter)` (competencies with outcomes; "aligned on its own" vs "included through"; Assessed from `assessedOutcomeIds`) | CourseDetail |

### 4.3 URL search state

| Page | Keys (all optional; defaults omitted from the URL) |
| --- | --- |
| `/exams` | `term` (periodId or `all`; default = current period), `grade`, `type`, `chip` (`draft\|scheduled\|in_progress\|closed\|published`), `flag` (`live\|failed\|ready\|empty\|action`), `sort` (`soonest\|latest\|name`), `group` (`grade`), `q`, `sel` (examId for quick look), `page`, `size` |
| `/exams/:examId` | `tab` (`overview\|subjects\|marks\|cards`; default `overview`, `cards` once closed), `paper` (examCourseId), `grade`, `section`, `marks` (`todo\|done`), `card` (cardId), `cardsChip` (`ng\|noRemark`), `cardsPage` |
| `/exams/new` | `copyFrom` (examId), `type`, `term` (prefill from Overview or list) |
| `/curriculum/:courseId` | `tab` keeps `overview\|sections\|standards` (labels change only, links keep working), `goals` (`all\|assessed\|gap`) |

PII rule: search text on the Marks and Result cards tabs (names, roll and EMIS numbers) stays in component state, not the URL, so it does not land in history, shared links or access logs. The list page `q` holds exam names only and may live in the URL.

---

## 5. Page specs

Copy keys are listed by prefix; every key is added to `en` and `ne` in the same PR.

### 5.1 Exams list (`/academics/exams`, Main.dc.html)

Files: rewrite `routes/exams/index.tsx`; new `components/exams/list/{ExamsBand,ExamsToolbar,ExamsList,ExamQuickLook}.tsx` mirroring `apps/finance/src/components/billing/invoices-month/*`. The page is a flex column `gap-5 p-6` with an `sr-only` h1, as `InvoicesPage`.

| Region | Component and props | Data | Copy (`examModule.list.*`) |
| --- | --- | --- | --- |
| Band head | `PulseBand head`: "**Exams** · academic year {year} · today, {schoolToday}" + `BandAction tone="blue"` Export + `BandAction tone="primary" href="/exams/new"` Create exam | year label `useYearLabel`, today `schoolToday` | `head`, `export`, `create` |
| TermStrip | `PulseBand lead` → `MonthStrip marks="ticks"`, one column per grading period + `all` ("All year"); `now` on the period containing today; ticks per exam toned by status; `MonthStripKey` row: Scheduled, In progress, Closed, Published + "Terms come from the academic year's grading periods" | `buildExamsView().strip` | `strip.*`, `key.*` |
| Section 1 | `PulseSection tone="orange" label="In {term}"` value "{n} exams", caption grade list, `StackBar` blue/orange/violet, line "1 scheduled · 1 in progress · 1 closed". The canvas link "Term report →" is left out: no term report page exists in this wave | `view.termSection` | `section.term.*` |
| Section 2 | `PulseSection tone="teal" label="Marks coming in"`: one `MeterLine` per in-progress or next scheduled exam. Until B22: in-progress lines show "in progress · open mark sheets →" without numbers; scheduled lines "opens {date}" | B22 later | `section.marks.*` |
| Section 3 | `PulseSection tone="red" label="To do"`: `Flag orange` ends today, `Flag red` results failed, `Flag violet` cards to publish, `Flag gold` draft with no subjects; hint "Pick one to show those exams". Flags with 0 are not rendered; all zero → "Nothing needs you" line | `view.flags` | `flags.*` |
| Toolbar | `SearchPill` (exam name), `PillSelect` Term / Grade / Type (gold when active), spacer, `PillSelect` Sort, `SegmentedControl` Exams / By grade | options from periods, enabled grades, exam pattern | `toolbar.*` |
| Chips | `FilterChips` All, Draft, Scheduled, In progress, Closed, Published with counts over the term-filtered set; `AlertChip` "Needs action {n}" (= union of flags); `ChipsShowing` | `view.chips`, `view.showing` | `chips.*`, `showing.*` |
| Key | `ListKey`: "Late — ends today: last exam day and marks still open", end "Dates in BS, AD beneath" (AD schools: no end item). The Marks bar item appears with B22 | — | `key.*` |
| Table | `ExamsList` (rounded-2xl, uppercase 12 px headers as `InvoicesList`): checkbox · Exam (name, sub "{type} · {term} · {n subjects}", red note for flags) · Grades (chips, `gradeListLabel` collapses runs) · Marks (only with B22; hidden while quick look open) · Dates (BS line, AD sub, `whenNote` red "ends today" / blue "in {n} days") · Status chip. Row click or Enter → `sel`. "By grade" groups rows under grade headers (an exam appears under each of its grades) | `view.rows`; subject count from `useExamCoursesMany` for the visible page only | `table.*` |
| Pager | `Pager` 25/50 | client paging over the year | — |
| Selection | `SelectionContextBar` in the finance sticky wrapper: "{n} selected · all {status} / mixed statuses"; actions Change status (enabled when all rows share a status and the user can transition; opens `ConfirmSheet` listing each exam and its target, applies sequentially, reports per row), Print mark sheets (client print, added in E9 and hidden until then), Export rows (CSV); "Select all {n}" | — | `selection.*` |
| Quick look | `ExamQuickLook` in `QuickLookPanel` (400 px column, list compacts): eyebrow "{type} · {term}", status, "**{name}** · Grade …", big figure per state (in progress: "{pct}% marked" with B22 else "In progress"; scheduled "{n} days until it starts"; closed+failed "Failed"; closed+generated "{n} draft cards to publish"); block Subjects (paper name + "full marks"); block What happened (interim: Created, Last changed); actions primary per state (Enter marks / Open exam / Review and publish / Fix and try again) + outline Mark sheets; links "Open the whole exam →", "Delete draft" (draft only, `exams:delete`) | `exam`, papers, draft-card count | `quickLook.*` |

Figures:

- Chip counts, strip ticks, term section: `buildExamsView` over the year's exams.
- "ends today": `status === 'in_progress' && endDate === today` (strictly today; earlier end dates are "ended {n} days ago", also red).
- "results failed": `status === 'closed' && resultGenerationStatus === 'failed'`, plus `pending` older than 10 minutes (`updatedAt`) shown as failed-to-finish.
- "cards to publish": closed + generated exams; count from `GET /result-cards?examId&status=draft&limit=100` per such exam (typically 0–3 exams); `hasMore` shows "100+". B22 replaces it.
- "draft with no subjects": drafts whose `GET /exams/:id/courses` returns no items (drafts are few). B22 replaces it.
- Export: CSV of the filtered rows (name, type, term, grades, BS and AD dates, status) via `csvCell` from `@edforge/ui/csv`.

States: loading → `PulseBand` with `loading` placeholders ("—") and a `role="status"` line, never zeros; no current year → existing `NoCurrentAcademicYearEmptyState`; 403 on the list → existing refusal `EmptyState` (copy: "Exams are not turned on for your role yet. Ask EdForge to grant exam permissions."); list error → finance-style danger box with Retry; empty year → `EmptyState` "No exams this year" + Create exam (if allowed); filters empty → "No exams match" + Clear. Read-only roles (view without create): no Create, no selection checkboxes, quick-look primary is "Open exam".

AttentionCorner, `ExamSummary`, `ExamTable`, `BulkExamStatusDrawer` and `ExamDrawer` leave this page (deleted in E10).

### 5.2 Create and edit exam (`/exams/new`, `/exams/:examId/edit`, ExamForm/ExamEdit)

Files: `routes/exams/new.tsx`, `routes/exams/$examId.edit.tsx` (pattern of `routes/curriculum/$courseId.edit.tsx`: load, `LoadingState`, `EmptyState` not found, keyed form), `components/exams/form/{ExamFormPage,PapersEditor,ExamGradePicker,ExamFormRail}.tsx`, schema `schemas/exam.form.ts` rewritten. Structure copies `CourseFormPage` (react-hook-form + zod, `GuidedFormLayout`, `FormStep`, `SummaryRail`, `ErrorSummary`).

Header: back link ("Back to exams" / "Back to the exam"), h1 "Create exam" / "Edit exam" with status chip ("New draft" / current status), lede (`examModule.form.lede.create|edit`). Edit of a Scheduled exam shows the info callout: "This exam is scheduled. Staff can see its dates. Type, term and grades were fixed when it left Draft; subjects, marks schemes, dates and the name can still change until it starts." Edit of a Draft shows no callout; type and grades are editable, term stays locked (term is not in `updateExamSchema`; help "The term can't change after the exam is created. Delete the draft and create it again in another term.").

Access: create needs `exams:create`; edit needs `exams:update` and `status ∈ {draft, scheduled}`. Any other status redirects to the detail page with a toast "This exam has started, so it can no longer be edited." No permission → `PermissionDenied`.

| Step | Fields and components | Rules and data |
| --- | --- | --- |
| 1 Kind of exam and term | Exam type: `OptionCardGroup` over `examPattern` in server order (abbr chip + label + hint from `examModule.types.<key>`, `typeAbbr.<key>`, `typeHints.<key>`, incl. `monthly_test`); label suffix "{archetype} exam pattern" or "All exam types". Final selected → info callout about promotion. Academic year: `LockedValue` "{year} · current". Grading policy: `LockedValue` "{policyName} (school default)" + note "Turns marks into grades on result cards." Term: `OptionCardGroup` of grading periods (name, BS month range, AD range), help "Terms are set in Settings › Academic year. The exam's dates must fall inside the term." | Default term = period containing today, else the next one. No default policy → step state `error` with "This school has no default grading policy, so results can't be built. Set one in Settings › Academics › Grading." (link). Type/term locked after Draft via `LockedValue` with reason. |
| 2 Name | `TextField` (2–200), help with "Use '{suggestion}'" link button | `suggestExamName`; duplicate name in the year → warning, not error |
| 3 Grades sitting it | `ExamGradePicker`: one row per group from `examGradeGroups` (labels `examModule.form.gradeGroups.<archetypeKey>.<group>`, GENERIC fallback), each a `ChipMultiSelect` + "Select all/Clear"; summary chip "{grades}". PABSON-type archetypes: each chip has a `Tooltip` on hover and focus "Reported to IEMIS as {code}" (only when the canonical code differs) | Options only from `useSchoolEnabledGradeOptions` with `source === 'enabledGradeLevels'`. Any other source → `InlineAlert` "Set the grades this school teaches first" with a link to Curriculum › Grade map; the picker is not shown (the full fallback catalogue would 409 `EXAM_GRADE_LEVEL_NOT_ENABLED`). |
| 4 Dates | First day, Last day (`BSDateInput` or date input) with the other calendar beneath; Length `LockedValue` "{n} days" | Prefill from the term's `examStartDate/examEndDate` when present. Errors: both days; last before first; outside term ("These days are outside {term} ({range})."). Overlap with another exam sharing a grade → warning callout naming it, saving allowed. Edit: locked from In progress (not reachable, edit route redirects). |
| 5 Papers and marks | `PapersEditor`: toolbar `BandAction tone="gold"` "Copy from {source}" (hidden when no source), `PillSelect`-styled "Add a course · {n} available" opening an inline list of eligible courses (subject chip, name, mono code, grades, credit hours); table (Course · Split `Switch` · Theory full/pass · Practical full/pass · Full marks · Credit hours "from course" · remove); coverage line ok/warn; empty state "No papers yet…" | `eligibleCourses`: active courses whose `gradeLevels` overlap the exam's grades, minus added ones. New paper: full 100 single part, pass = ceil(full × archetype pass %), credit hours = `course.credits`. Split on: Theory 75 / Practical 25 with pass per part; parts must sum to full ("Parts make {sum}"); stored as `components[{code:'TH'|'PR', label, fullMarks, passMarks}]`, `maxMarks = Σ fullMarks`, `passingMarks = Σ passMarks`. Copy source: `pickCopySource` = most recent exam this year (else last year) whose grades overlap, preferring the same type; copies papers whose course is still eligible. Grades with no paper → "{grade} has no paper yet. It can be saved as a draft, not scheduled." Remove is disabled with reason when the paper has marks (edit of Scheduled; probe `GET /scores?examCourseId&limit=1`). |
| 6 Notes for staff | `TextareaField` → `description` (≤ 2000), placeholder "Seating plan, invigilation, what to bring…" | Owner check D10: confirm the parent app never renders `description` before the "Not shown to families" copy ships. |
| Danger zone (edit) | `cf-danger` → bordered `SectionCard` + `Button variant="danger"` "Delete exam" → `ConfirmSheet tone="danger"` | Shown when `exams:delete` and (Draft, or Scheduled with zero scores). Copy: "Allowed while it is Draft or Scheduled and has no marks. Closed and published exams are kept for records." |

Summary rail (`SummaryRail`, sticky at `xl`):

- Preview: name or "Untitled exam", chips status · type · term, grades, BS range, "{n} papers · full marks {sum}".
- Checks title "Ready to schedule?" (create) / "Still valid" (edit): `formRules` → Has a name · {type} is in the {archetype} exam pattern · At least one grade · Dates inside {term} · Every grade has a paper (todo, not error) · Theory + Practical add up on every paper · School has a default grading policy.
- Changes (edit): `ChangeDiff` of name, dates, papers, notes; "No changes yet."
- Record ("How it's recorded"): `SummaryRecord` rows Exam · Term ("Grading period of {year}") · Grades ("School codes, IEMIS codes at report time"; GENERIC: "School codes") · Papers ("{n} course papers, one per course") · Parts · Results ("One result card per student enrolment").
- Actions: primary "Save draft" / "Save changes"; outline "Save and schedule" (create, disabled until ready, with `aria-describedby` pointing at the first failing rule); ghost Cancel; footnote ("Drafts can be saved without papers." / "Ready: you can schedule it now." / "Changes are recorded in the exam's history." — the last only once B19 lands; until then "Changes are saved straight away.").

Saving:

1. Create: `POST /exams` → for each paper `POST /exams/:id/courses` with concurrency 3 → optional `PATCH /exams/:id/status {scheduled}` → navigate to `/exams/:id`. A failed paper does not roll back the exam (no atomic create today): the user lands on the edit page with `ErrorSummary` listing the papers that did not save and why (`EXAM_COURSE_GRADE_MISMATCH`, `PASSING_MARKS_EXCEEDS_MAX`). B24 (optional atomic create) would remove this path.
2. Edit: `PATCH /exams/:id` with changed fields only; papers through `diffPapers`: create, `PATCH` for maxMarks/passingMarks/creditHours, delete+create when components change and the paper has no marks (PATCH drops `components`, B8), blocked with reason when it has marks.
3. Client validation errors show `ErrorSummary` ("The exam wasn't saved. Fix {n} thing(s) first:") with anchors to steps; step badges turn `error`.
4. Leaving with unsaved changes: TanStack `useBlocker` + `beforeunload` → `ConfirmSheet` "Discard your changes?" (Keep editing / Discard).
5. Server errors map through `parseApiError`: `EXAM_TYPE_NOT_ALLOWED_FOR_ARCHETYPE`, `EXAM_GRADE_LEVEL_NOT_ENABLED`, `EXAM_LOCKED` get plain sentences in `examModule.errors.*`.

### 5.3 Exam details (`/exams/:examId`, ExamDetail.dc.html)

Files: rewrite `routes/exams/$examId.tsx` (adds `validateSearch`), new `components/exams/detail/{ExamHero,ExamOverviewTab,ExamSubjectsList,MarksTab,MarkSheet,ResultCardsTab,ResultCardQuickLook}.tsx`, `hooks/usePublishExam.ts`.

#### 5.3.1 Hero

`PageHero`:

- Back link "Exams".
- Title `examName`; subtitle "{type} · {term} · Grade {list} · {BS range} ({AD range})".
- State: `ExamStatusChip` + sentence (`examModule.detail.sentence.*`): draft "Add papers, then schedule." · scheduled "Starts {date}. Papers can still change." · in_progress "Ends {today|date} · {marked} of {expected} papers marked." · closed "{n} result cards ready to review." / "Building result cards…" / "Results could not be built." · published "Results are with families since {date}."
- Steps: 5 segments (`role="img"`, label "Step {n} of 5: {status}") + "Step {n} of 5 · next: {next}".
- Primary (`ap-cta`), only with transition rights and a forward step: Schedule exam · Start exam · Close exam and build results · Publish exam and {n} result cards. Disabled with the reason beneath when a blocking check fails: draft (no papers / a grade without a paper / dates outside the term / no default policy), closed (generation pending: "Waiting for result cards." / failed: "Results failed to build.").
- Teacher (enter-marks only): no primary; line "You enter marks for your subjects. The principal moves the exam between stages."
- `MoreMenu`: Edit exam… (draft/scheduled, `exams:update`) · Back to Draft… (scheduled) · Back to Scheduled… (in_progress) · Print mark sheets (E9) · divider · Delete exam… (danger; disabled with reason outside the delete rule, §5.2). Items the user can never use are omitted, not disabled.

Lifecycle confirmations (`ConfirmSheet`, copy keyed `examModule.confirm.<from>_<to>.{title,body,cta}`, B20 done in the frontend):

| From → to | Checks shown | Copy essentials |
| --- | --- | --- |
| draft → scheduled | papers ≥ 1; every grade covered; dates in term | "Staff see the dates. Subjects stay editable until the exam starts." |
| scheduled → draft | — | "Type and grades become editable again." |
| scheduled → in_progress | students on the roster (Σ `byGradeLevel` over exam grades); first day reached (warning, not a block) | "Mark sheets open for {n} students. Subjects and marks schemes lock." |
| in_progress → scheduled | marks entered (count) | "{n} marks are already entered and will be kept. Mark sheets close, and subjects become editable again: subjects that already have marks can't be removed or have their full marks lowered." |
| in_progress → closed | unmarked papers (warning "graded NG on result cards"); invalid marks none; default grading policy; while B23 is open: "{n} papers belong to optional subjects; students not taking them will get NG" (warning) | "Marks lock and draft result cards are built. This can't be undone in this version." Confirm tone danger. |
| closed → published | marks locked; draft cards ready; students with an NG (warning) | "The exam and all {n} result cards become visible to students and parents. Published results are final in this version." Runs the publish flow (§5.3.6) with progress in the sheet. |

After a successful transition the query invalidates; closing switches to `tab=cards` (pending state polls).

#### 5.3.2 Tabs

`Tabs` with one `tabpanel` id each: Overview · Subjects ({papers}) · Marks ({pct} or "—") · Result cards ({n} / "…" pending / "!" failed / "—" none). Tab in `?tab`.

#### 5.3.3 Overview tab

| Region | Component | Source |
| --- | --- | --- |
| Summary band | `PulseBand` without head; `PulseSection violet` "Students sitting" {n} "active enrolments", line "{a} in Grade 9 · {b} in Grade 10"; `PulseSection teal` "Papers marked" {pct} "{marked} of {expected} papers" + `StackBar` teal/gold + "{papers} subjects × {students} students"; `PulseSection orange` "Result cards" {n or —} + state caption | students: `byGradeLevel` (caveat: summary counts by enrolment status, the Lambda by `isActive`; B11 aligns them); marked: interim `subjectProgress` per paper from `GET /scores?examCourseId&limit=250` pages (one exam, bounded by papers × ceil(scores/250)), replaced by B17; cards: `resultGenerationStatus` + card count |
| Marks by subject | `SectionCard` "Marks by subject" + action "Open mark sheets" (`tab=marks`); `MeterLine` per paper "{done} / {expected}" | same as above |
| Exam facts | `SectionCard` "Exam" with a definition grid: Type, Term ("{name} · {months}"), Dates (BS), Dates (AD), Grades, Academic year, Grading ("{policyName}, school default · {rule}" by `schemeType`), Promotion ("Not used: only a Final exam's published cards feed promotion" / Final: "Its published cards feed promotion") | exam, default policy |
| History | `SectionCard` "History" with `ActivityTimeline` | interim: Created {date} · {name}; Last changed {date} · {name}. With B19: transitions, paper and mark-scheme changes from `GET /academics/audit?entity=Exam&id=` |

#### 5.3.4 Subjects tab

Lock callout: role without update → "Only the principal or exam coordinator changes subjects."; status ≥ in_progress → "Subjects and marks schemes lock once the exam starts, so every paper is marked against the same scheme." Toolbar line "**{n} subjects** · full marks {sum} · each is a course taught in {grades}" + `BandAction primary` "Add subject" → `/exams/:id/edit#sec-subjects` (one paper editor in the product; `ExamSubjectsTab`'s editor is retired). Table: Subject (name + mono code) · Marks scheme ("Theory 75 · pass 27" per part) · Full marks · Pass rule ("Pass each part" / "Pass {n}") · Credit hours ("from the course" when equal to `course.credits`) · edit/remove icons (link to the edit page; remove blocked when the paper has marks). Data: `useExamCourses`.

#### 5.3.5 Marks tab

| Region | Component | Behaviour and data |
| --- | --- | --- |
| Toolbar | `SearchPill` (local state) "Student or roll number"; `PillSelect` Subject (papers; Teacher sees theirs first, marked "yours"); `PillSelect` Section (sections of the paper's course in the exam's grades; default the teacher's own section, else "All"); `SegmentedControl` grade (one option per exam grade + "All grades") | `?paper`, `?section`, `?grade` |
| Chips | `FilterChips` All {n} · To mark {n} · Marked {n}; `AlertChip` "Below pass {n}"; showing "{scheme} · pass each part" | counts from the loaded page when the grade's roster fits one page; otherwise totals from `subjectProgress` and "—" for page-local filters |
| Key | `ListKey`: "Your subjects: {list}" (Teacher) / "all {n} (principal)"; "Blank paper: graded NG on the result card". With B9: "Absent: graded NG" · "Exempt: left out of full marks, GPA and pass/fail" | `useMyExamCourseIds` |
| Locks | `InlineAlert info`: not yours → "You don't teach this subject in {grades}, so you can read these marks but not change them."; before start → "Mark sheets open when the exam starts."; closed/published → "Marks are locked because the exam is {status}. Result cards use them as they are." | status, abilities |
| Switch guard | `InlineAlert warning role=alert` "{n} unsaved mark(s) in {subject}. Save or discard them before switching subject." when changing paper/section/grade/page with dirty cells | — |
| Sheet | table: Student (`Avatar`, name, "{grade} · Section {x} · Roll {n}") · one `MarkCell` per part ("/ {full}", `inputmode="numeric"`, `aria-label` "{part} mark for {name}, out of {full}", `aria-invalid`, red "Max {full}") · Total / {full} · Result chip (Not marked / Passed both parts / Below a part's pass mark (gold) / Check marks (red)) | roster: `useExamRosterPage` (one grade, 50 per page, server `search`, active statuses filtered in the page) or, with a section chosen, the section roster; marks: scores for the paper keyed by `enrollmentId` |
| Save bar | sticky inside the table box: "{n} unsaved change(s)" / "Fix the marks in red before saving" / "All changes saved" / "Read only"; hint "Enter next row · Tab next mark"; Discard; Save marks | `markSheetDiff` → bulk POST (`correlationId` per save, chunks ≤ 250) for new marks; `PATCH /scores/:id {rawScore}` for changed single-part marks; changed split-part marks are locked with "Editing a saved Theory/Practical mark is waiting on the backend" (B10) |

Writes are offered only when status is `in_progress` (the canvas rule; the server also accepts `scheduled`, B7) and `enterMarks(courseId)` is true.

Not taking (R2): when the paper's course has sections, students in none of them are shown greyed "Not taking this subject" with no inputs, and counted separately. Until B23 they still get NG on their card, which is why the close sheet warns.

#### 5.3.6 Result cards tab

States:

- none: `EmptyState` "Result cards appear when the exam closes" + body from the canvas.
- pending: `EmptyState` with spinner, `role="status"` "Working out results for {n} students", body "This usually takes under a minute. If it takes longer than 10 minutes you'll be offered Try again."
- failed: `InlineAlert danger role=alert` "Results could not be built." + reason from `lastGenerationError` mapped by code when B5 lands (`NO_DEFAULT_POLICY` → the canvas sentence with a link to Settings), raw text never shown (fallback: "Something went wrong while building results. Marks are kept."); button Try again → `backendPending('Rebuild results', ['POST /academics/exams/:id/results/regenerate (B4)'], {everyClick: true})`, only for users with transition rights.
- generated: the list below.

| Region | Component | Source |
| --- | --- | --- |
| Band | `PulseSection teal` "Graded in every subject" (division: "Passed every subject") {pct} "{n} of {total} students" + `StackBar` teal/red; `PulseSection violet` "Average GPA" "students without an NG" (division: "Average percentage" "of students who passed every subject"); `PulseSection red` "To check": `Flag red` "{n} with an NG" (division "failed a subject"), `Flag gold` "{n} no remark yet"; hint "All {n} cards publish together with the exam" / "Published with the exam on {date}" | `cardStats` over the full set; when the set is larger than 500, values show "—" with caption "Totals need the results summary (coming)" (B17) |
| Toolbar | `SearchPill` (local) "Student or EMIS number"; `PillSelect` Grade; Sort "Rank" (enabled only with the full set); `BandAction blue` "Mark ledger" (CSV of the full set; > 500 → `backendPending('Mark ledger', ['GET /academics/exams/:id/summary · cursor + sort (B17)'])`) | — |
| Table | Student (avatar, name, "EMIS {n}" when present) · Class · Total / {totalMaxMarks} · GPA + Grade (letter_gpa) or Percentage + Division (division; Fail red) · Position · Card status | card fields: `studentIdentity`, `totalScore`, `totalMaxMarks`, `termGpa`, `overallGrade`, `percentage`, `division`, `result`, `classRank`, `status`. Column header "Position (all grades)" for multi-grade exams until B15 |
| Pager | `Pager` Prev/Next over a cursor stack (no numbered jumps) in paged mode; client pages in full-set mode | — |
| Quick look | `ResultCardQuickLook` (`QuickLookPanel`): "EMIS {n}", status; "**{name}** · {grade} · Section {x}"; headline = server `overallGrade` + "GPA {termGpa}" or division / "Fail"; block Subjects: `cardLines` (subject, "Theory {a} · Practical {b}", marks, grade chip; AB for `notGraded`); Total row; NG callout from `ngSubjects` ("NG in {subject}. Absent for this paper." / "Theory {x} is below the theory pass mark of {y}."); Conduct `TextField`, Class teacher's remark `TextareaField`; actions Save conduct and remark (sends only changed, non-empty fields to `PATCH …/conduct` and `…/remark`), Print card (`openReportCardPrint`); footnote "Publishes with the exam" / "Published {date} · visible to parents" | `?card` |

Card fields are read-only when the card is published, or the user lacks `result-cards:update` (D7 may grant remark to class teachers).

Publish flow (interim until B3), in `usePublishExam`:

1. Preconditions: exam `closed`, `resultGenerationStatus === 'generated'`, `result-cards:approve` and exam transition rights.
2. Load all draft cards for the exam (paged by 100).
3. `PATCH /result-cards/:id/publish` with concurrency 4; the sheet shows "Publishing cards {done} of {n}"; 409 on an already-published card counts as done.
4. Only when every card is published: `PATCH /exams/:id/status {published}`.
5. Any failure stops, keeps the sheet open with "Published {done} of {n} cards. The exam is still closed. Try again to finish." Re-running skips published cards.
6. A published exam with draft cards (legacy data) gets a hero warning and a "Publish remaining {n} cards" action.

### 5.4 Course details (`/curriculum/:courseId`, CourseDetail.dc.html)

Files: refactor `routes/curriculum/$courseId.tsx` into `components/curriculum/course-detail/{CourseBanner,CourseAbout,CourseClasses,LearningGoalsTab,AlignStandardsDrawer}.tsx`; delete the placeholder `StandardsTab()` and local `ActionsDropdown` (→ `MoreMenu`). Tab ids stay `overview|sections|standards`; labels become About · Classes ({sections}) · Learning goals ({planned outcomes}).

| Region | Component | Source |
| --- | --- | --- |
| Banner | `CourseBanner`: soft tint of the course hue, two decorative circles (CSS, `aria-hidden`), mono code chip, h1 course name, line "{requirement} {subject} · Grade {list} · {year}"; side: status badge, "Edit course" (`courses:edit` → `/curriculum/:id/edit`), `MoreMenu` (existing archive/status/print actions) | `useCourse`; hue from `course-hue.ts` |
| Facts | `FactsLine`: {credits} credit hours · {periodsPerWeek} periods a week (omitted when unset) · {n} classes · {n} students · {n} exams this year · Subject area {area} | sections: `useSections({courseId})` (enrolled counts summed); exams: §5.4.1 |
| About · Happening now | `TodoCards` (max 3): in-progress exam with this paper ("{name} marks", "{marked} of {expected} papers marked · exam ends {when}", "Open mark sheet" → `/exams/:id?tab=marks&paper=`); "{n} learning goals not checked yet" (with coverage, `acadStandards` on); next scheduled exam ("Starts {date} · {scheme}") | §5.4.1, coverage |
| About · left column | `SectionCard` Description (+Edit link), Learning objectives (`objectives[]`), Materials | course |
| About · right column | Classification definition grid (Subject, Subject area, Requirement, Course type, Curriculum `curriculumRef`, Duration, Course code, Grades); "In exams this year" (name, scheme, status chip, link); Record (Created, Last updated via `formatSchoolDate`) | course; §5.4.1 |
| Classes | header "**{n} sections** · {students} students · {year}" + "Add section" (`classrooms:create` → `/classrooms/create?courseId=`); one row per section (tile, "Grade {g} · Section {x}", teacher, room, schedule, capacity meter, status badge) linking to `/classrooms/:sectionId`; empty: `EmptyState` "No sections yet" + the canvas copy, changed to "Exams can still use the course; students who aren't in a section of it get NG for its paper until EdForge separates 'not taking' from 'absent'." until B23 | `useSections` (paged as today) |
| Learning goals | behind `acadStandards`. Band: head "**Learning goals** · {framework} · coverage for {year}" + `BandAction primary` "Align standards" (`courses:edit`); `PulseSection violet` "Outcomes planned" {n} "under {m} competencies"; `PulseSection teal` "Assessed" {a} "of {n}" + `StackBar`; `PulseSection gold` "To do" `Flag` "{n} not assessed yet". Toolbar `SearchPill`, `PillSelect` Grade, link "Manage frameworks" (`/curriculum?tab=standards`). `FilterChips` All / Assessed / Not yet. Grouped table: competency header row ("{code} · {desc}" + Competency chip + "aligned · all {n} outcomes planned · {a} assessed" + Remove when aligned directly); outcome rows (mono code, description, "Aligned on its own" / "Included through {code}", grades, Assessed teal / Not yet assessed gold, remove when aligned on its own) | `GET /academics/learning-standards/coverage?schoolId&academicYearId&courseId` (`alignedOutcomeIds`, `assessedOutcomeIds`, `evidence`), catalogue `getLearningStandards`, `course.learningStandardIds`; `goalGroups` |
| Align standards drawer | `Drawer` with `CourseStandardsPicker` filtered to the course's subject and grades; already covered items checked and disabled ("already covered"); footer "{n} selected" + Align {n} standards | `PATCH /academics/courses/:id {learningStandardIds}` (max 100); remove uses the same PATCH |

#### 5.4.1 Exams by course (B21 interim)

Until `GET /academics/exams?courseId=` exists, `useCourseExams(courseId)` reads the year's exams (already cached from the list) and, for exams not in Draft, their papers (`useExamCoursesMany`, bounded by the year's exam count, usually < 30), and keeps exams with a paper for this course. The facts "exams this year" and "In exams this year" use it. When B21 lands the hook switches to the server filter; the component does not change.

States: course loading skeleton (existing `CourseSkeleton`), not found, coverage error → `InlineAlert` with Retry inside the tab only, `acadStandards` off → the tab is not rendered (no placeholder tab).

### 5.5 Academics overview (`/academics`, Overview.dc.html)

Files: rewrite `routes/overview.tsx`; new `components/overview/{TodayHero,ExamPipeline}.tsx`, `lib/overview/todo.ts`; delete `components/overview-v2/AcademicsFilterRow.tsx`, the `StatBand` and AttentionCorner use here, and the `from/to/gradeLevel` filter state in `useAcademicsOverviewV2` (keep its CSV export only if the owner wants it elsewhere; D9).

| Region | Component | Source |
| --- | --- | --- |
| Hero | `PageHero`: "Good {morning\|afternoon\|evening}, {firstName}" (school time zone), subtitle "{weekday}, {BS date} · {AD date} · {term}, week {n}"; actions outline "Enrol student" (`students:create`), primary "Take attendance" (`attendance:create`) | user from `ABACContext`; term and week from grading periods (`floor((today − startDate)/7) + 1`) |
| To do today | h2 "To do today" + red count chip + help "Most urgent first · clears as you act"; `TodoCards` from `buildTodoFeed` (max 6) | attendance: `todayAttendanceSummary` ("{recorded} of {sections} sections marked so far", CTA first unmarked section); exams: ends today ("{marked} of {expected} papers marked" from B17 when present, otherwise "Marks still open"; the "{n} teachers still marking" clause waits for B17), results failed, closed with draft cards ("Publish {name} results", "{n} result cards are ready to review"); at-risk attendance from `alerts` (names of the first two + "and {n} more"); each card one sentence and one action |
| Facts line | `FactsLine`: students enrolled · grades · active sections · attendance last 30 days · exams this term | existing overview data + year exams |
| Exam pipeline | `SectionCard` "Exams · where each one is" + "All exams"; `ExamPipeline`: five columns by status with count; items name + one line (draft: "Grade {list} · {n} subjects / no subjects yet"; scheduled "starts {date}"; in progress "Ends {when} · marks {pct}% in" with B22, else "In progress", meter only with B22; closed "Results ready to publish" / "Results failed to build" (warning text); published "{n} cards with families") | year exams + the same bounded reads as the list (shared query keys, so the list and overview do not fetch twice) |
| Widgets | `WidgetGrid` with Attendance trend and At-risk students (existing cards, `bare` mode) | existing |

Exams items render only for users with `exams:view`; without it the pipeline and exam to-dos are absent (no refusal box on the Overview).

---

## 6. Permissions, security and trust

### 6.1 Resource map (frontend ABAC)

Add to `packages/abac/src/permissions.ts` `Resource`: `'exams' | 'exam-scores' | 'result-cards'`, and to `SERVER_RULES` in `server-permissions.ts`:

| Frontend pair | Server permission today | After B1 |
| --- | --- | --- |
| `exams:view` | `exams:view` | same |
| `exams:create` | `exams:create` | same |
| `exams:edit` | `exams:update` | same |
| `exams:manage` (lifecycle) | `exams:update` | `exams:transition` |
| `exams:delete` | `exams:delete` | same |
| `exam-scores:edit` | `exams:update` | `exam-scores:enter` (scoped to own section-course) |
| `result-cards:view` | `result-cards:view` | same |
| `result-cards:edit` | `result-cards:update` | same (+ class-teacher remark, D7) |
| `result-cards:approve` (publish) | `result-cards:publish` | same |

`ROLE_PERMISSIONS` fallbacks for these resources stay empty for school roles until B1 ships, so they match `GET /roles/defaults` (`server-permissions.test.ts` enforces this). Exam pages stop reading `assessments`.

### 6.2 What each role sees

| Role | After B1 (proposal) | Until B1 |
| --- | --- | --- |
| TenantAdmin | everything | everything |
| Principal | everything | refusal state on Exams; no exam items on Overview |
| VicePrincipal | everything except delete (D2) | same as Principal |
| Teacher | list and detail read-only; Marks writable for own papers; result cards only for own class (D7) | refusal state |
| Accountant, Staff, Parent, Student | nothing (academics is staff-only; Parent/Student never reach `/academics`) | same |

### 6.3 Trust rules

- **No action that 403s.** Each control checks its pair from §6.1 and `examAbilities`. A control the role can never use is omitted; a control blocked by state is disabled with the reason as visible text.
- **Destructive steps confirm** in `ConfirmSheet` with consequences in plain words: delete exam, remove paper, back to Scheduled (marks kept), close (irreversible), publish (final), discard form.
- **Published is final**: hero sentence, sheet copy, locked cards ("Published {date} · visible to parents"), no Edit or Delete in the menu.
- **History**: interim Created/Last changed with names; full history (transitions, paper changes, mark edits) needs B19. Mark edits never show who changed a mark until B19, and the UI says "History of mark changes is coming" in the History box rather than implying none happened.
- **PII**: EMIS numbers and student names render only in staff views behind `result-cards:view` or `exam-scores:edit`; search text is not URL-persisted (§4.3); CSV filenames use exam name and date only; `backendPending` logs endpoints, never row data; no student data in console or toasts.
- **Cosmetic scoping is labelled.** `useMyExamCourseIds` has a header comment saying the server does not scope mark writes until B1.

---

## 7. Archetype and calendar

| Concern | Source of truth | UI behaviour |
| --- | --- | --- |
| Exam types | `GET /exams/exam-pattern` (`examPattern`, `archetype`) | option cards in server order; labels for all six keys; null archetype → "All exam types" |
| Grade choices | school `enabledGradeLevels` (school-first codes) | grouped by `examGradeGroups`; group names per archetype key with GENERIC fallback; never canonicalised in the picker |
| IEMIS hint | `schoolGradeToCanonical` + archetype `complianceForms` includes `IEMIS_*` | tooltip only for such archetypes |
| Grading scheme | default policy `schemeType` (`letter_gpa` / `division`), `letterGrades`, `divisions` | card columns, band labels, Grading fact, NG wording ("with an NG" vs "failed a subject") |
| Pass-mark default | archetype `promotionDefaults.passingThresholdPct` (PABSON 35, GENERIC 60) | prefill only, editable (D8) |
| Calendar | workspace `calendarSystem` | BS first with AD beneath, or AD only; `BSDateInput`; month names from `@edforge/date-utils` |
| Language | i18n `ne` / `en`; digits via `localDigits` | all figures locale-formatted |

---

## 8. Backend asks

`backendPending` endpoints to add to `PendingEndpoint` in `apps/academics/src/lib/backend-pending.ts` are marked ⏳; "hide" means the control is hidden or shown locked with copy, because a toast would mislead.

| Ask | Backend change | Frontend until it lands | HQ decision |
| --- | --- | --- | --- |
| B1 | Registry + `DEFAULT_ROLE_PERMISSIONS`: `exams:view\|create\|update\|transition\|delete`, `exam-scores:enter` (scoped by `StaffSectionAssociation` to the course), `result-cards:view\|update\|publish`; controllers switch transition and score writes to the new actions | gate on server pairs (§6.1); school roles see the refusal state | **Yes**: grants per role (D1), VP delete (D2), teacher card access (D7) |
| B2 | `transitionStatus` 409 guards with reason codes: schedule needs ≥ 1 paper and every grade covered; close needs papers; publish needs `generated` | same checks client-side as blocking checks | No |
| B3 | Exam publish cascades to draft cards (or `POST /exams/:id/result-cards/publish`) in one operation | client publish loop (§5.3.6) | **Yes**: is the interim loop acceptable for pilots (D4) |
| B4 | `POST /academics/exams/:id/results/regenerate` (replaces cards; allowed when failed or pending > 10 min) + route in `tenant-api-prod.json`/`route-map.json` | ⏳ Try again toast (every click) | No (urgent) |
| B5 | `lastGenerationError` → `{code, detail}` (`NO_DEFAULT_POLICY`, `NO_PAPERS`, `NO_ENROLMENTS`, …) | generic sentence; raw text never shown | No |
| B6 | `deleteExam` only draft/scheduled without scores; `updateExam` type/grades draft only, dates locked from in_progress, 409 when published | delete offered per §5.2; edit route redirects from in_progress | No |
| B7 | `acceptsScoreWrites` → `in_progress` only | writes offered only in progress | No |
| B8 | Block exam-course delete or `maxMarks` cut once scores exist; PATCH applies `components` and `learningStandardIds` | remove/lower blocked by probe; component change = delete+create only when no marks | No |
| B9 | `ExamScore.attendance: present\|absent\|exempt`; exempt excluded from full marks, GPA weight, pass/fail | hide attendance column; blank = NG copy | **Yes**: confirm Exempt is wanted and who may set it (D11) |
| B10 | Upsert on `(examCourseId, enrollmentId)`, dedupe existing duplicates (repair job), `DELETE …/scores/:id`, `componentScores` on PATCH | E0b hotfix: changed marks via PATCH; split-paper edits locked ⏳ | No (data repair is urgent) |
| B11 | `GET /exams/:id/roster?gradeLevel&sectionId&cursor` with the Lambda's predicate, paged | one grade page at a time from enrolments; section roster when a section is picked | No |
| B12 | `creditHours` defaults to `course.credits` server-side | client prefill | No |
| B13 | Grading policy must contain one `isTerminalFail` row (validation + migration) | show policy problems in the form readiness rule | No |
| B14 | NEB/CEHRD: a part below its pass mark → NG for the subject; any NG → overall NG, GPA withheld | show server values; NG callout | **Yes**: confirm rule and the PABSON letter table (D5) |
| B15 | `classRank` per grade, NG unranked, fill `sectionRank` | "Position (all grades)" header | with D5 |
| B16 | `Exam.gradingPolicyId` (default = school default at create, frozen at close) | locked value showing the default | **Yes**: per-exam policy wanted? (D6) |
| B17 | `GET /exams/:id/summary` (per-paper expected/marked/absent, pass rate, mean, distribution, per-teacher progress) + cursor paging and sort on result cards | interim bounded counts on detail; band "—" above 500 cards; ⏳ Mark ledger above 500 | No |
| B18 | Validate `termId` belongs to the year and dates fall inside it | client validation | No |
| B19 | Exam, paper, score and card writes in `/academics/audit` | interim Created/Last changed | No |
| B20 | (frontend) confirm and button labels keyed from→to | done in E0 | No |
| B21 | `GET /academics/exams?courseId=` | derived from year papers (§5.4.1) | No |
| **B22** (new) | `GET /academics/exams/summary?schoolId&academicYearId`: per exam `{papers, fullMarks, gradesCovered, expected, marked, draftCards, publishedCards}`; or maintain these on the exam row | bounded reads; Marks column and pipeline meters hidden | No |
| **B23** (new) | Paper population = students associated with a section of the paper's course; Lambda skips, not NGs, papers a student does not take; roster (B11) uses the same rule | "Not taking" rows greyed; close sheet warning; Classes empty-state copy | **Yes**: confirm optional-subject model (D3) |
| **B24** (new, optional) | `POST /exams` accepts `courses[]` atomically | sequential create with recovery to the edit page | No |
| **B25** (new) | Reject a second paper for the same course on one exam (409 `EXAM_COURSE_DUPLICATE`) | added courses are not offered | No |
| **B26** (new) | At most one Final per grade per year (409 `EXAM_FINAL_EXISTS`) | warning in the form | **Yes**: is it a hard rule (D12) |

Ed-Fi notes: an exam paper is an `Assessment` per course offering and a mark is a `StudentAssessment`; "absent" and "exempt" map to a reason-not-tested descriptor, not a zero (B9); a student who does not take a course should have no `StudentAssessment` at all (B23). Result cards stay keyed by `enrollmentId` (`ReportCard` per `StudentSchoolAssociation`).

---

## 9. Decisions needed

| # | Who | Question | Working answer in this plan |
| --- | --- | --- | --- |
| D1 | HQ | Grant B1 permissions to Principal, VicePrincipal, Teacher as proposed? | UI built for the proposal |
| D2 | HQ/Owner | May a Vice Principal delete exams? | No |
| D3 | HQ/Owner | Optional subjects: paper population from section associations (B23)? | Yes |
| D4 | HQ | Ship the interim client publish loop before B3? | Yes, behind `acadExamDetail` |
| D5 | HQ | NEB rule (B14) and PABSON letter table (D+/D/E vs D/NG) | Show server values until confirmed |
| D6 | HQ/Owner | Per-exam grading policy (B16) or school default only? | Default only in V1 |
| D7 | HQ/Owner | Should a class teacher see their class's cards and edit remarks; should other teachers see cards at all? | Class teacher: view + remark; others: no |
| D8 | HQ | Pass mark per part: archetype 35% default, editable? | Yes |
| D9 | Owner | Remove Enrolment-by-grade and Staff-roster widgets and the date filters from Overview? | Yes (canvas) |
| D10 | Owner | Confirm `description` ("Notes for staff") never shows in the parent app | Must confirm before E3 ships |
| D11 | HQ/Owner | Keep Exempt (B9), and who sets it? | Principal only |
| D12 | HQ | One Final per grade per year as a hard rule (B26)? | Warning only |

---

## 10. Delivery

Branch `design/wave-4-academics-exams` off `origin/main` in a worktree. Each ticket is one PR into it; UI rollout flags are added to `ACAD_UI_FLAGS` in `packages/config/src/acad-flags.ts` (`off` → `internal` → `all`), and the old page renders while a flag is off.

| Ticket | What | Files (add · change · delete) | Tests | Flag/route |
| --- | --- | --- | --- | --- |
| **E0b** (hotfix, first) | Stop duplicate marks | change `components/exams/ExamScoresTab.tsx` (changed marks via `useUpdateExamScore`; split edits locked), `hooks/useExamScores.ts` | unit: diff splits creates/patches/blocked; component (MSW): editing a saved mark sends PATCH, not bulk | none (bug fix, ships to `main` directly) |
| **E0** | Foundations | add `lib/exams/{status,search,dates,grades,name,papers,readiness,marks,cards,abilities}.ts` + tests; change `packages/abac/src/{permissions,server-permissions}.ts` (+tests); `lib/backend-pending.ts` (exam endpoints); `services/academics.service.ts` (`deleteExam`, coverage `courseId`); hooks in §4.1; i18n skeleton keys (types incl. `monthly_test`, statuses, confirm from→to) in en+ne; `e2e/fixtures/academics.ts` exam mocks (§10.2) | vitest per pure fn (BS ranges via shared converter, overlaps, coverage, diffPapers, markSheetDiff, cardStats incomplete → null, abilities matrix) | none (no UI change) |
| **E1** | Page-kit additions | add `page-kit/{FilterChips,ListKey,BandAction,MoreMenu,ConfirmSheet,PageHero,MeterLine,TodoCards,FactsLine}.tsx` + `index.ts`; change `MonthStrip.tsx`, `Pulse.tsx`; finance `ActionsMenu.tsx` re-exports `MoreMenu`; finance toolbars switch to `FilterChips`/`ListKey`/`BandAction` (no visual change) | unit/a11y: menu roving focus and Escape, sheet focus trap and `alertdialog`, strip with 3/4 columns and ticks, chips `aria-pressed`; visual regression light + Dusk; finance e2e still green | none |
| **E2** | Exams list | rewrite `routes/exams/index.tsx`; add `components/exams/list/*`, `lib/exams/list-view.ts`; router `validateSearch` | unit: `buildExamsView` (chips add up, flags, term default, by grade); component: role gating (TenantAdmin vs refused), quick look open/close via `sel`, selection same-status rule, export CSV; e2e (TenantAdmin + Principal fixtures): band, term strip filter, flag filter, quick look, refused state for Principal until B1 | `acadExamsList` |
| **E3** | Create and edit pages | add `routes/exams/new.tsx`, `routes/exams/$examId.edit.tsx`, `components/exams/form/*`; router routes; rewrite `schemas/exam.form.ts`; list Create and detail Edit point here when on | component: step rules, ErrorSummary anchors, term prefill and exam-window dates, grade picker only from enabled codes, papers split sum, copy-from, save sequence (exam then papers then schedule) incl. partial failure, blocker on dirty leave, edit of Scheduled locks type/grades; e2e: create a draft with two papers, save and schedule | new routes (safe); entry points behind `acadExamForm` |
| **E4** | Detail shell | rewrite `routes/exams/$examId.tsx`; add `ExamHero`, `ExamOverviewTab`, `ExamSubjectsList`; delete use of `ResultCardsDrawer`/`ExamDrawer` there | component: sentence and primary per status (5 × roles), blocked reasons, menu items per status/role, each confirm sheet copy, delete rule probe; e2e: schedule → start → back to scheduled with marks warning | `acadExamDetail` |
| **E5** | Marks tab | add `MarksTab`, `MarkSheet`, `hooks/useExamRosterPage.ts`, `useMyExamCourseIds`; retire `ExamScoresTab` usage | component: lock states, teacher own-paper gating, switch guard, Enter/Tab keyboard, invalid max, bulk vs PATCH, not-taking rows, no draining (asserts one enrolment page request per grade); e2e Teacher fixture: own paper editable, other read-only | `acadExamDetail` |
| **E6** | Result cards tab + publish | add `ResultCardsTab`, `ResultCardQuickLook`, `hooks/usePublishExam.ts` | unit: publish loop resumes and stops on failure, exam transition last; component: pending polling, failed copy and Try again toast, division vs letter columns, stats "—" above 500, remark save sends only changed fields, published read-only; e2e: close → pending → generated → publish | `acadExamDetail` |
| **E7** | Course details | refactor `routes/curriculum/$courseId.tsx` into `components/curriculum/course-detail/*`, add `lib/curriculum/learning-goals.ts`, `hooks/useCourseExams.ts`; delete `StandardsTab()` placeholder, `ActionsDropdown` | unit: `goalGroups` (included-through, assessed); component: tabs keep `?tab` values, Learning goals hidden with `acadStandards` off, align/remove PATCH bodies; e2e: course page tabs | `acadCourseDetail` |
| **E8** | Overview | rewrite `routes/overview.tsx`; add `components/overview/*`, `lib/overview/todo.ts`; change `hooks/useAcademicsOverviewV2.ts` (drop filter state); delete `AcademicsFilterRow.tsx` | unit: feed order and cap, week of term; component: exam items absent without `exams:view`; e2e overview spec updated | `acadOverviewToday` |
| **E9** | Print mark sheets | add `components/exams/MarkSheetPrint.tsx` (blank or filled sheet per paper and section, school letterhead as `ReportCardPrint`), menu and selection actions | component: one page per section, BS dates | with `acadExamDetail` |
| **E10** | Clean-up and docs | delete `ExamDrawer.tsx`, `ResultCardsDrawer.tsx`, `BulkExamStatusDrawer.tsx` + test, `ExamSummary.tsx`, `ExamTable.tsx`, `ExamSubjectsTab.tsx`, `ExamScoresTab.tsx`, `EXAM_STATUS_META`; remove unused i18n keys (en+ne) and the four flags; update `specs/academics/exams.md`; add `docs/design/wave-4/README.md` handoff (tickets → PRs, figure sources, asks → issues) | full suites; grep shows no imports of deleted files | flags removed |

Order: E0b → E0 → E1 → E2 → E3 → E4 → E5 → E6 → E7 → E8 → E9 → E10 (11 tickets plus the hotfix; E7 and E8 can run in parallel with E5/E6 after E1).

### 10.1 Gates per PR

```bash
pnpm turbo typecheck && pnpm turbo lint && pnpm vitest run
PLAYWRIGHT_START_SERVER=1 pnpm test:e2e:smoke
```

Plus: `pnpm vitest run packages/i18n` (parity), the visual-regression spec for page-kit changes (light and Dusk), and a render-path check in `pnpm dev:mvp` at each URL with the flag set to `internal` (CLAUDE.md: type checks do not catch wrong-file edits). Never against production or an operator tenant; never commit `e2e/.auth/` or `e2e/.mcp-artifacts/`; browsers from `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`.

### 10.2 e2e fixture changes (`e2e/fixtures/academics.ts`)

- `exam-pattern`: return `{archetype: 'PABSON', examPattern: ['unit_test','terminal','send_up','pre_board','final']}` (today it returns display strings that are not pattern keys) and a GENERIC variant.
- `GET /academics/exams?…`: seven exams matching the canvas (one per status, one failed generation, one draft without papers), with grading periods to match.
- `…/courses`, `…/scores` (incl. one split paper), `GET /result-cards` (letter and division variants, one NG absent, one NG part-fail), enrolment summary, one enrolment page per grade.
- Permission responses per role (`GET /users/me/permissions`): TenantAdmin full; Principal/Teacher without exam pairs (today) and with the B1 proposal (flag in the fixture) so both states are tested.
- Write routes return the DTOs the hooks expect; the publish loop route counts calls.

### 10.3 i18n and Dusk checklist (every UI ticket)

- New keys under `examModule.{list,form,detail,marks,cards,confirm,errors,typeHints,typeAbbr}`, `curriculumModule.courseDetail.*`, `moduleOverview.today.*`; en and ne added together; plurals `_one/_other`; no string concatenation for sentences (one key per sentence with values).
- Status words: Draft, Scheduled, In progress, Closed, Published (fix "In Progress" and the untranslated Nepali type labels).
- Numbers, dates and digits through the i18n formatters and `localDigits`.
- Colours only from tokens; check crayon soft/ink contrast ≥ 4.5:1 in Dusk for chips, flags and the course banner; decorative banner circles use `color-mix` on tokens.
- Focus rings `--border-focus` on every interactive element; 44 px targets for the hero primary and sheet buttons.

---

## 11. Risks

| Risk | Mitigation |
| --- | --- |
| B1 slips: the redesign ships to a module only TenantAdmin can use | E2–E6 still land behind flags; HQ decision D1 is the first item for HQ |
| Interim publish loop leaves a half-published exam | cards first, exam last, resumable, explicit partial copy; replaced by B3 |
| Optional-subject NG (R2) produces wrong published results before B23 | close-sheet warning, Classes copy, D3 raised now; owner may hold publishing for Grades 9–10 until B23 |
| Duplicate marks already in production | E0b stops new ones; B10 repair job cleans old ones; `subjectProgress` counts distinct enrolments meanwhile |
| Interim per-row reads grow with exam count | bounded to the visible page and to drafts/closed exams; shared query keys; replaced by B22 |
