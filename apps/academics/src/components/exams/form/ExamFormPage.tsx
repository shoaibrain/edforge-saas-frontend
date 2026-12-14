/**
 * Create and edit exam as a full page (plan §5.2, ExamForm.dc.html /
 * ExamEdit.dc.html). Six steps on the left, the summary rail on the right.
 *
 * Saving: create posts the exam, then its papers three at a time, then
 * optionally schedules it; a paper that fails does not roll back the exam
 * (no atomic create until B24): the page lands on the edit page listing what
 * did not save. Edit re-reads the exam first and stops if someone else
 * changed it (a client check until B28), patches changed fields only, and
 * applies the paper diff (a parts change creates the new paper first, then
 * deletes the old one, carrying its learning standards; B8).
 */
import { readDomainCode } from '@edforge/api-client/errors'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { CourseResponseDto, CreateExamCourseDto, ExamCourseResponseDto, ExamResponseDto, UpdateExamCourseDto, UpdateExamDto } from '@aibrains/shared-types'
import {
  Button,
  ChangeDiff,
  CheckList,
  ConfirmSheet,
  DateInput,
  ErrorSummary,
  FormStep,
  GuidedFormLayout,
  InlineAlert,
  LockedValue,
  OptionCardGroup,
  SummaryRail,
  SummaryRecord,
  type CheckItem,
  type ErrorSummaryItem,
  type FormStepState,
} from '@edforge/ui'
import { Input, Textarea } from '@edforge/ui/forms'
import { formatSchoolDate, schoolDateRangeParts } from '@edforge/date-utils'
import { ArrowLeft } from 'lucide-react'
import { ExamStatusChip } from '../ExamStatusChip'
import { ExamGradePicker } from './ExamGradePicker'
import { PapersEditor } from './PapersEditor'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import { examKeys, useDeleteExam } from '../../../hooks/useExams'
import { examCourseKeys } from '../../../hooks/useExamCourses'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { defaultTerm, examLength, findOverlaps } from '../../../lib/exams/dates'
import { archetypePassPct, gradeListLabel } from '../../../lib/exams/grades'
import { suggestExamName } from '../../../lib/exams/name'
import { diffPapers, eligibleCourses, paperDraftFromSaved, papersFromSource, paperStandards, paperTotals, pickCopySource, sittingOf, type PaperDraft } from '../../../lib/exams/papers'
import { dateProblem, formRules, type ExamDraft } from '../../../lib/exams/readiness'
import { deleteAllowed } from '../../../lib/exams/abilities'
import { mapLimit } from '../../../lib/exams/paging'
import {
  createExam,
  createExamCourse,
  deleteExamCourse,
  getExam,
  getExamCourses,
  parseApiError,
  transitionExamStatus,
  updateExam,
  updateExamCourse,
} from '../../../services/academics.service'
import { useAcademicsI18n } from '../../../lib/i18n'

/** Papers that did not save on create, shown once on the edit page it lands on. */
const pendingFailures = new Map<string, ErrorSummaryItem[]>()

export interface ExamFormPageProps {
  ctx: ExamsContext
  mode: 'create' | 'edit'
  exam?: ExamResponseDto
  savedPapers?: ExamCourseResponseDto[]
  yearExams: readonly ExamResponseDto[]
  /** Saved papers with marks (edit of a Scheduled exam); null while the full score read is running. */
  withMarks: ReadonlySet<string> | null
  marksCount: number | null
  prefill?: { type?: string; term?: string; copyFrom?: string }
}

export function ExamFormPage({ ctx, mode, exam, savedPapers = [], yearExams, withMarks, marksCount, prefill }: ExamFormPageProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.form.${key}`, o)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const coursesQuery = useAllSchoolCourses(ctx.schoolId, {}, !!ctx.schoolId)
  const courseKey = coursesQuery.courses.map((c) => c.courseId).join(',')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the hook rebuilds its array every render; the ids say when it changed
  const courses = useMemo(() => coursesQuery.courses as unknown as CourseResponseDto[], [courseKey])
  const passPct = archetypePassPct(ctx.archetype)
  const isEdit = mode === 'edit' && !!exam
  const scheduled = isEdit && exam?.status === 'scheduled'

  const initialTerm = exam?.termId ?? (prefill?.term && ctx.terms.some((tm) => tm.id === prefill.term) ? prefill.term : defaultTerm(ctx.terms, ctx.today)?.id) ?? ''
  const initialType = exam?.examType ?? (prefill?.type && ctx.pattern.includes(prefill.type) ? prefill.type : ctx.pattern.includes('terminal') ? 'terminal' : (ctx.pattern[0] ?? ''))
  const term0 = ctx.terms.find((tm) => tm.id === initialTerm)
  const initial = useRef<ExamDraft & { description: string }>({
    name: exam?.examName ?? '',
    type: initialType,
    termId: initialTerm,
    grades: exam?.gradeLevels ?? [],
    startDate: exam?.startDate ?? term0?.examStartDate ?? '',
    endDate: exam?.endDate ?? term0?.examEndDate ?? '',
    papers: savedPapers.map((p) => paperDraftFromSaved(p, courses.find((c) => c.courseId === p.courseId), passPct)),
    description: exam?.description ?? '',
  })
  const [draft, setDraft] = useState(initial.current)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [serverErrors, setServerErrors] = useState<ErrorSummaryItem[]>(() => (exam ? (pendingFailures.get(exam.examId) ?? []) : []))
  const [askDiscard, setAskDiscard] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const [copying, setCopying] = useState(false)
  const deleteExam = useDeleteExam()

  useEffect(() => {
    if (exam) pendingFailures.delete(exam.examId)
  }, [exam])

  // Course grades arrive after the papers: fill them in once (a no-op returns
  // the same draft, so this never loops).
  useEffect(() => {
    if (courses.length === 0) return
    setDraft((d) => {
      let changed = false
      const papers = d.papers.map((p) => {
        if (p.courseGrades.length) return p
        const c = courses.find((x) => x.courseId === p.courseId)
        if (!c) return p
        changed = true
        return { ...p, courseGrades: c.gradeLevels ?? [], courseCredits: c.credits }
      })
      if (!changed) return d
      initial.current = { ...initial.current, papers }
      return { ...d, papers }
    })
  }, [courses])

  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }))
  const term = ctx.terms.find((tm) => tm.id === draft.termId)
  const rules = formRules(draft, { term, pattern: ctx.pattern, hasDefaultPolicy: !ctx.policyMissing })
  const dp = dateProblem(draft, term)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial.current)

  const blocker = useBlocker({ shouldBlockFn: () => dirty && !saving, withResolver: true, enableBeforeUnload: () => dirty && !saving })

  const typeLabel = (type: string) => t(`examModule.types.${type}`)
  const day = (d: string) => (d ? formatSchoolDate(d, 'medium', { calendar: ctx.calendar, language: ctx.lang }) : '—')
  const otherCal = (d: string) => (d && ctx.bs ? formatSchoolDate(d, 'medium', { calendar: 'gregorian', language: ctx.lang }) : '')
  const gl = (codes: readonly string[]) => gradeListLabel(codes, ctx.gradeOrder, ctx.gradeLabel)
  const ordinals = ['1', '2', '3', '4'].map((n) => t(`examModule.ordinals.${n}`))
  const suggestion = suggestExamName({ type: draft.type, term, yearLabel: ctx.yearLabel, existing: yearExams.filter((e) => e.examId !== exam?.examId).map((e) => e.examName), words: { ordinals, typeLabel: t(`examModule.typeLabels.${draft.type}`) } })
  const duplicate = yearExams.some((e) => e.examId !== exam?.examId && e.examName.trim().toLowerCase() === draft.name.trim().toLowerCase())
  const overlaps = findOverlaps({ examId: exam?.examId, startDate: draft.startDate, endDate: draft.endDate, gradeLevels: draft.grades }, yearExams)
  const secondFinal = draft.type === 'final' && yearExams.some((e) => e.examId !== exam?.examId && e.examType === 'final' && (e.gradeLevels ?? []).some((g) => draft.grades.includes(g)))
  const eligible = eligibleCourses(courses, draft.grades, draft.papers)
  const sourceExam = mode === 'create' ? (prefill?.copyFrom ? yearExams.find((e) => e.examId === prefill.copyFrom) : pickCopySource(yearExams, draft.grades, draft.type, exam?.examId)) : undefined

  const copyPapers = async () => {
    if (!sourceExam) return
    setCopying(true)
    try {
      const src = await getExamCourses(sourceExam.examId, ctx.schoolId)
      const copied = papersFromSource(src.items, eligible, passPct)
      set({ papers: [...draft.papers, ...copied] })
      toast.success(k('papers.copied', { count: copied.length }))
    } catch (error) {
      toast.error(parseApiError(error).message)
    } finally {
      setCopying(false)
    }
  }

  const step = (ids: string[]): FormStepState => {
    const cs = rules.checks.filter((c) => ids.includes(c.id))
    if (tried && cs.some((c) => c.status === 'error')) return 'error'
    return cs.every((c) => c.status === 'ok') ? 'done' : 'idle'
  }
  const errorItems: ErrorSummaryItem[] = tried
    ? [
        ...(draft.name.trim().length < 2 ? [{ fieldId: 'exam-name', message: k('errors.name') }] : []),
        ...(!draft.type || !ctx.pattern.includes(draft.type) ? [{ fieldId: 'sec-type', message: k('errors.type') }] : []),
        ...(draft.grades.length === 0 ? [{ fieldId: 'sec-grades', message: k('errors.grades') }] : []),
        ...(dp ? [{ fieldId: 'exam-start', message: dp === 'outside' ? k('errors.outside', { term: term?.name ?? '' }) : k(`errors.${dp}`) }] : []),
        ...(rules.checks.find((c) => c.id === 'parts')?.status === 'error' ? [{ fieldId: 'sec-subjects', message: k('errors.parts') }] : []),
      ]
    : []
  const allErrors = [...serverErrors, ...errorItems]

  const papersPayload = (p: PaperDraft): Omit<CreateExamCourseDto, 'schoolId'> & { schoolId: string } => {
    const tot = paperTotals(p, { theory: t('examModule.form.papers.theory'), practical: t('examModule.form.papers.practical') })
    return {
      schoolId: ctx.schoolId,
      courseId: p.courseId,
      maxMarks: tot.maxMarks,
      passingMarks: tot.passingMarks,
      ...(p.creditHours !== undefined ? { creditHours: p.creditHours } : {}),
      ...(tot.components ? { components: tot.components } : {}),
      ...(p.learningStandardIds?.length ? ({ learningStandardIds: p.learningStandardIds } as object) : {}),
      ...(sittingOf(p) as object),
    }
  }
  const failureItem = (p: PaperDraft, error: unknown): ErrorSummaryItem => {
    const parsed = parseApiError(error)
    const code = parsed.code ?? readDomainCode(error)
    const known = code ? t(`examModule.errors.${code}`, { defaultValue: '' }) : ''
    return { fieldId: 'sec-subjects', message: k('errors.paperFailed', { course: p.courseName, reason: known || parsed.message }) }
  }
  const examError = (error: unknown) => {
    const parsed = parseApiError(error)
    const code = parsed.code ?? readDomainCode(error)
    const known = code ? t(`examModule.errors.${code}`, { defaultValue: '' }) : ''
    setServerErrors([{ fieldId: 'sec-type', message: known || parsed.message }])
  }

  const finish = async (examId: string, to: 'detail' | 'edit') => {
    await queryClient.invalidateQueries({ queryKey: examKeys.all })
    await queryClient.invalidateQueries({ queryKey: examCourseKeys.list(examId) })
    initial.current = draft
    if (to === 'edit') navigate({ to: '/exams/$examId/edit', params: { examId } })
    else navigate({ to: '/exams/$examId', params: { examId }, search: {} as never })
  }

  const saveCreate = async (schedule: boolean) => {
    setTried(true)
    if (rules.saveBlocked || (schedule && rules.scheduleBlocked)) return
    setSaving(true)
    setServerErrors([])
    try {
      const created = await createExam({
        examName: draft.name.trim(),
        schoolId: ctx.schoolId,
        academicYearId: ctx.academicYearId,
        termId: draft.termId,
        examType: draft.type as ExamResponseDto['examType'],
        gradeLevels: draft.grades,
        startDate: draft.startDate,
        endDate: draft.endDate,
        ...(draft.description.trim() ? { description: draft.description.trim() } : {}),
      })
      const failures: ErrorSummaryItem[] = []
      await mapLimit(draft.papers, 3, async (p) => {
        try {
          await createExamCourse(created.examId, papersPayload(p))
        } catch (error) {
          failures.push(failureItem(p, error))
        }
      })
      if (failures.length) {
        pendingFailures.set(created.examId, failures)
        toast.error(k('saved.partial', { count: failures.length }))
        await finish(created.examId, 'edit')
        return
      }
      if (schedule) await transitionExamStatus(created.examId, ctx.schoolId, 'scheduled')
      toast.success(schedule ? k('saved.scheduled') : k('saved.draft'))
      await finish(created.examId, 'detail')
    } catch (error) {
      examError(error)
    } finally {
      setSaving(false)
    }
  }

  const saveEdit = async () => {
    if (!exam) return
    setTried(true)
    if (rules.saveBlocked) return
    setSaving(true)
    setServerErrors([])
    try {
      const fresh = await getExam(exam.examId, ctx.schoolId)
      if (fresh.version !== exam.version) {
        setConflict(true)
        return
      }
      const data: UpdateExamDto = {}
      const i0 = initial.current
      if (draft.name.trim() !== i0.name) data.examName = draft.name.trim()
      if (draft.startDate !== i0.startDate) data.startDate = draft.startDate
      if (draft.endDate !== i0.endDate) data.endDate = draft.endDate
      if (draft.description.trim() !== i0.description.trim() && draft.description.trim()) data.description = draft.description.trim()
      if (exam.status === 'draft') {
        if (draft.type !== i0.type) data.examType = draft.type as UpdateExamDto['examType']
        if (JSON.stringify(draft.grades) !== JSON.stringify(i0.grades)) data.gradeLevels = draft.grades
      }
      // A paper sat outside the new dates would refuse the date move (409 EXAM_DATES_EXCLUDE_SITTINGS): clear its day first, then re-send it below.
      const stranded = new Set(
        data.startDate !== undefined || data.endDate !== undefined
          ? savedPapers.filter((p) => { const d = sittingOf(p).sittingDate; return !!d && (d < draft.startDate || d > draft.endDate) }).map((p) => p.examCourseId)
          : [],
      )
      for (const id of stranded) await updateExamCourse(exam.examId, id, { sittingDate: null, startTime: null, endTime: null } as unknown as UpdateExamCourseDto)
      if (Object.keys(data).length) await updateExam(exam.examId, ctx.schoolId, data)
      const base = savedPapers.map((p) => (stranded.has(p.examCourseId) ? { ...p, sittingDate: undefined, startTime: undefined, endTime: undefined } : p))
      const diff = diffPapers(base, draft.papers)
      const failures: ErrorSummaryItem[] = []
      await mapLimit(diff.create, 3, async (p) => {
        try {
          await createExamCourse(exam.examId, papersPayload(p))
        } catch (error) {
          failures.push(failureItem(p, error))
        }
      })
      for (const u of diff.update) {
        try {
          await updateExamCourse(exam.examId, u.examCourseId, u.data as UpdateExamCourseDto)
        } catch (error) {
          failures.push(failureItem(u.draft, error))
        }
      }
      for (const r of diff.replace) {
        try {
          await createExamCourse(exam.examId, papersPayload({ ...r.draft, learningStandardIds: paperStandards(r.old) }))
          await deleteExamCourse(exam.examId, r.old.examCourseId)
        } catch (error) {
          failures.push(failureItem(r.draft, error))
        }
      }
      for (const old of diff.remove) {
        try {
          await deleteExamCourse(exam.examId, old.examCourseId)
        } catch (error) {
          failures.push({ fieldId: 'sec-subjects', message: k('errors.paperFailed', { course: old.courseName ?? old.courseCode ?? '', reason: parseApiError(error).message }) })
        }
      }
      if (failures.length) {
        setServerErrors(failures)
        await queryClient.invalidateQueries({ queryKey: examCourseKeys.list(exam.examId) })
        // Some papers may have saved: the list's `papersTotal` is stale (read again on the next visit).
        await queryClient.invalidateQueries({ queryKey: examKeys.all, refetchType: 'none' })
        return
      }
      toast.success(k('saved.changes'))
      await finish(exam.examId, 'detail')
    } catch (error) {
      examError(error)
    } finally {
      setSaving(false)
    }
  }

  const back = () => (isEdit && exam ? navigate({ to: '/exams/$examId', params: { examId: exam.examId }, search: {} as never }) : navigate({ to: '/exams', search: {} as never }))
  const cancel = () => (dirty ? setAskDiscard(true) : back())

  const checks: CheckItem[] = rules.checks.map((c) => ({
    id: c.id,
    status: c.status === 'pending' ? 'pending' : c.status,
    label: c.id === 'type' ? k('checks.type', { type: typeLabel(draft.type), pattern: ctx.archetype ?? k('allTypes') }) : t(`examModule.checks.${c.key}`, c.values),
  }))
  const statusLabels = { ok: t('examModule.checks.statusLabels.ok'), warn: t('examModule.checks.statusLabels.warn'), error: t('examModule.checks.statusLabels.error'), pending: t('examModule.checks.statusLabels.pending') }
  const changes = isEdit
    ? [
        ...(draft.name !== initial.current.name ? [{ field: 'name', label: k('fields.name'), before: initial.current.name, after: draft.name }] : []),
        ...(draft.startDate !== initial.current.startDate || draft.endDate !== initial.current.endDate ? [{ field: 'dates', label: k('fields.dates'), before: `${day(initial.current.startDate)} – ${day(initial.current.endDate)}`, after: `${day(draft.startDate)} – ${day(draft.endDate)}` }] : []),
        ...(draft.papers.length !== initial.current.papers.length || JSON.stringify(draft.papers) !== JSON.stringify(initial.current.papers) ? [{ field: 'papers', label: k('fields.papers'), before: k('papers.count', { count: initial.current.papers.length }), after: k('papers.count', { count: draft.papers.length }) }] : []),
        ...(draft.description !== initial.current.description ? [{ field: 'notes', label: k('fields.notes'), before: initial.current.description || '—', after: draft.description || '—' }] : []),
      ]
    : []
  const totalMarks = draft.papers.reduce((n, p) => n + paperTotals(p).maxMarks, 0)
  const range = draft.startDate && draft.endDate ? schoolDateRangeParts(draft.startDate, draft.endDate, 'medium', { calendar: ctx.calendar, language: ctx.lang, secondary: true }) : null
  const canDelete = isEdit && ctx.perms.delete && exam && deleteAllowed(exam.status, exam.status === 'draft' ? 0 : marksCount)
  const scheduleReasonId = 'exam-schedule-reason'

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6">
      <button type="button" onClick={cancel} className="inline-flex items-center gap-1.5 rounded-md text-sm text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {isEdit ? k('backToExam') : k('backToExams')}
      </button>
      <h1 className="mt-2 flex flex-wrap items-center gap-3 text-3xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">
        {isEdit ? k('editTitle') : k('createTitle')}
        {exam ? <ExamStatusChip status={exam.status} /> : <ExamStatusChip status="draft" label={k('newDraft')} />}
      </h1>
      <p className="mt-1 max-w-3xl text-sm text-[rgb(var(--text-secondary))]">{isEdit ? k('lede.edit') : k('lede.create')}</p>

      {scheduled && (
        <InlineAlert className="mt-4" variant="info" title={k('scheduledTitle')}>
          {k('scheduledBody')}
        </InlineAlert>
      )}
      {conflict && (
        <InlineAlert className="mt-4" variant="warning" role="alert" title={k('conflict.title')}>
          <span>{k('conflict.body')} </span>
          <button type="button" className="font-semibold underline" onClick={() => window.location.reload()}>
            {k('conflict.reload')}
          </button>
        </InlineAlert>
      )}

      <form
        noValidate
        className="mt-6"
        aria-label={isEdit ? k('editTitle') : k('createTitle')}
        onSubmit={(e) => {
          e.preventDefault()
          void (isEdit ? saveEdit() : saveCreate(false))
        }}
        onKeyDown={(e) => {
          const target = e.target as HTMLElement
          if (e.key === 'Enter' && target.tagName !== 'TEXTAREA' && target.getAttribute('type') !== 'submit') e.preventDefault()
        }}
      >
        <GuidedFormLayout
          rail={
            <SummaryRail
              label={k('rail.label')}
              eyebrow={k('rail.preview')}
              title={draft.name.trim() || k('rail.untitled')}
              preview={
                <div className="flex flex-col gap-1.5 text-sm text-[rgb(var(--text-secondary))]">
                  <span className="flex flex-wrap gap-1.5">
                    {exam ? <ExamStatusChip status={exam.status} /> : <ExamStatusChip status="draft" />}
                    {draft.type && <ExamStatusChip status="closed" label={typeLabel(draft.type)} />}
                    {term && <ExamStatusChip status="scheduled" label={term.name} />}
                  </span>
                  <span>{draft.grades.length ? k('rail.grades', { grades: gl(draft.grades) }) : k('rail.noGrades')}</span>
                  {range && <span>{range.primary}</span>}
                  <span>{k('rail.papers', { count: draft.papers.length, marks: formatNumber(totalMarks) })}</span>
                </div>
              }
              checksTitle={isEdit ? k('rail.stillValid') : k('rail.ready')}
              checks={<CheckList label={isEdit ? k('rail.stillValid') : k('rail.ready')} items={checks} statusLabels={statusLabels} />}
              changesTitle={isEdit ? k('rail.changes') : undefined}
              changes={isEdit ? <ChangeDiff rows={changes} emptyLabel={k('rail.noChanges')} wasLabel={k('rail.was')} nowLabel={k('rail.now')} /> : undefined}
              recordTitle={k('rail.record')}
              record={
                <SummaryRecord
                  rows={[
                    { term: k('record.exam'), value: draft.type ? k('record.examValue', { type: typeLabel(draft.type), term: term?.name ?? '—' }) : '—' },
                    { term: k('record.term'), value: k('record.termValue', { year: ctx.yearLabel }) },
                    { term: k('record.grades'), value: ctx.archetype === 'PABSON' ? k('record.gradesIemis') : k('record.gradesSchool') },
                    { term: k('record.papers'), value: k('record.papersValue', { count: draft.papers.length }) },
                    { term: k('record.parts'), value: k('record.partsValue') },
                    { term: k('record.results'), value: k('record.resultsValue') },
                  ]}
                />
              }
              actions={
                <>
                  <Button type="submit" isLoading={saving} disabled={saving}>
                    {isEdit ? k('rail.saveChanges') : k('rail.saveDraft')}
                  </Button>
                  {!isEdit && ctx.perms.transition && (
                    <Button type="button" variant="outline" disabled={saving || rules.scheduleBlocked} aria-describedby={rules.scheduleBlocked ? scheduleReasonId : undefined} onClick={() => saveCreate(true)}>
                      {k('rail.saveSchedule')}
                    </Button>
                  )}
                  <Button type="button" variant="ghost" onClick={cancel} disabled={saving}>
                    {t('examModule.confirm.cancel')}
                  </Button>
                </>
              }
              footnote={
                <span id={scheduleReasonId}>
                  {isEdit
                    ? k('rail.editNote')
                    : rules.scheduleBlocked && rules.firstBlocking
                      ? k('rail.notReady', { rule: checks.find((c) => c.id === rules.firstBlocking?.id)?.label as string })
                      : k('rail.readyNote')}
                </span>
              }
            />
          }
        >
          {allErrors.length > 0 && <ErrorSummary title={k('errors.summary', { count: allErrors.length })} errors={allErrors} />}

          <FormStep id="sec-type" number={1} title={k('steps.type.title')} description={k('steps.type.description')} state={step(['type', 'policy'])} stateLabels={{ done: t('examModule.checks.statusLabels.ok'), error: t('examModule.checks.statusLabels.error') }}>
            {scheduled ? (
              <LockedValue label={k('fields.type')} value={typeLabel(draft.type)} reason={k('locks.type')} />
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                  {k('fields.type')} <span className="text-xs font-normal text-[rgb(var(--text-tertiary))]">{ctx.archetype ? k('pattern', { archetype: ctx.archetype }) : k('allTypes')}</span>
                </p>
                <OptionCardGroup
                  label={k('fields.type')}
                 
                  value={draft.type}
                  onChange={(type) => set({ type })}
                  options={ctx.pattern.map((type) => ({ value: type, title: `${t(`examModule.typeAbbr.${type}`)} · ${typeLabel(type)}`, hint: t(`examModule.typeHints.${type}`) }))}
                />
                {draft.type === 'final' && <InlineAlert variant="info">{k('finalNote')}</InlineAlert>}
                {secondFinal && <InlineAlert variant="warning">{k('secondFinal')}</InlineAlert>}
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              <LockedValue label={k('fields.year')} value={k('yearValue', { year: ctx.yearLabel })} reason={k('locks.year')} />
              {ctx.policy ? (
                <LockedValue label={k('fields.policy')} value={k('policyValue', { name: ctx.policy.policyName })} reason={k('policyNote')} />
              ) : (
                <InlineAlert variant="danger" title={k('noPolicyTitle')}>
                  {k('noPolicyBody')}
                </InlineAlert>
              )}
            </div>
            {isEdit ? (
              <LockedValue label={k('fields.term')} value={term ? `${term.name} · ${schoolDateRangeParts(term.startDate, term.endDate, 'monthDay', { calendar: ctx.calendar, language: ctx.lang })?.primary ?? ''}` : '—'} reason={k('locks.term')} />
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium text-[rgb(var(--text-primary))]">{k('fields.term')}</p>
                <OptionCardGroup
                  label={k('fields.term')}
                 
                  value={draft.termId}
                  onChange={(termId) => {
                    const next = ctx.terms.find((tm) => tm.id === termId)
                    set({ termId, ...(next?.examStartDate && next.examEndDate && !dirtyDates(draft, initial.current) ? { startDate: next.examStartDate, endDate: next.examEndDate } : {}) })
                  }}
                  options={ctx.terms.map((tm) => {
                    const r = schoolDateRangeParts(tm.startDate, tm.endDate, 'monthDay', { calendar: ctx.calendar, language: ctx.lang, secondary: true })
                    return { value: tm.id, title: tm.name, hint: r ? [r.primary, r.secondary].filter(Boolean).join(' · ') : '' }
                  })}
                />
                <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('termHelp')}</p>
              </div>
            )}
          </FormStep>

          <FormStep id="sec-name" number={2} title={k('steps.name.title')} description={k('steps.name.description')} state={step(['name'])}>
            <label htmlFor="exam-name" className="text-sm font-medium text-[rgb(var(--text-primary))]">
              {k('fields.name')} <span aria-hidden="true" className="text-[rgb(var(--state-danger-fg))]">*</span>
            </label>
            <Input id="exam-name" value={draft.name} maxLength={200} invalid={tried && draft.name.trim().length < 2} aria-describedby="exam-name-help" onChange={(e) => set({ name: e.target.value })} />
            <p id="exam-name-help" className="text-xs text-[rgb(var(--text-secondary))]">
              {tried && draft.name.trim().length < 2 ? <span className="text-[rgb(var(--state-danger-fg))]">{k('errors.name')}</span> : k('nameHelp')}{' '}
              {suggestion && suggestion !== draft.name && (
                <button type="button" className="font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={() => set({ name: suggestion })}>
                  {k('useSuggestion', { name: suggestion })}
                </button>
              )}
            </p>
            {duplicate && <InlineAlert variant="warning">{k('duplicateName')}</InlineAlert>}
          </FormStep>

          <FormStep id="sec-grades" number={3} title={k('steps.grades.title')} description={k('steps.grades.description')} state={step(['grades'])}>
            {ctx.gradeChoices.length === 0 && !ctx.gradesLoading ? (
              <InlineAlert variant="warning" title={k('noGradesTitle')}>
                {k('noGradesBody')}
              </InlineAlert>
            ) : (
              <ExamGradePicker choices={ctx.gradeChoices} value={draft.grades} onChange={(grades) => set({ grades })} archetype={ctx.archetype} locked={scheduled} invalid={tried && draft.grades.length === 0} />
            )}
            {draft.grades.length > 0 && !scheduled && <p className="text-sm text-[rgb(var(--text-secondary))]">{k('gradesChosen', { grades: gl(draft.grades) })}</p>}
          </FormStep>

          <FormStep id="sec-dates" number={4} title={k('steps.dates.title')} description={k('steps.dates.description', { term: term?.name ?? '' })} state={step(['dates'])}>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="exam-start" className="text-sm font-medium text-[rgb(var(--text-primary))]">{k('fields.first')}</label>
                {ctx.bs ? (
                  <DateInput id="exam-start" calendarSystem={ctx.calendar} value={draft.startDate} max={term?.endDate} today={draft.startDate || term?.startDate || ctx.today} onChange={(v) => set({ startDate: v })} />
                ) : (
                  <Input id="exam-start" type="date" value={draft.startDate} invalid={tried && !!dp} min={term?.startDate} max={term?.endDate} onChange={(e) => set({ startDate: e.target.value })} />
                )}
                <span className="text-xs text-[rgb(var(--text-tertiary))]">{draft.startDate ? otherCal(draft.startDate) : ''}</span>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="exam-end" className="text-sm font-medium text-[rgb(var(--text-primary))]">{k('fields.last')}</label>
                {ctx.bs ? (
                  <DateInput id="exam-end" calendarSystem={ctx.calendar} value={draft.endDate} max={term?.endDate} today={draft.endDate || draft.startDate || term?.startDate || ctx.today} onChange={(v) => set({ endDate: v })} />
                ) : (
                  <Input id="exam-end" type="date" value={draft.endDate} invalid={tried && !!dp} min={draft.startDate || term?.startDate} max={term?.endDate} onChange={(e) => set({ endDate: e.target.value })} />
                )}
                <span className="text-xs text-[rgb(var(--text-tertiary))]">{draft.endDate ? otherCal(draft.endDate) : ''}</span>
              </div>
              <LockedValue label={k('fields.length')} value={draft.startDate && draft.endDate && !dp ? k('days', { count: examLength(draft.startDate, draft.endDate) }) : '—'} reason={k('lengthNote')} />
            </div>
            {dp && (tried || (draft.startDate && draft.endDate)) ? (
              <p role="alert" className="text-sm font-medium text-[rgb(var(--state-danger-fg))]">
                {dp === 'outside' ? k('errors.outside', { term: term?.name ?? '' }) : k(`errors.${dp}`)}
              </p>
            ) : (
              !dp && term && <p className="text-sm text-[rgb(var(--state-success-fg))]">{k('insideTerm', { term: term.name })}</p>
            )}
            {overlaps.length > 0 && <InlineAlert variant="warning">{k('overlap', { name: overlaps[0]?.examName ?? '', count: overlaps.length })}</InlineAlert>}
          </FormStep>

          <FormStep id="sec-subjects" number={5} title={k('steps.papers.title')} description={k('steps.papers.description')} state={step(['papers', 'parts'])}>
            {coursesQuery.isLoading ? (
              <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('papers.loadingCourses')}</p>
            ) : (
              <PapersEditor
                papers={draft.papers}
                onChange={(papers) => set({ papers })}
                courses={courses}
                grades={draft.grades}
                gradeOrder={ctx.gradeOrder}
                gradeLabel={ctx.gradeLabel}
                passPct={passPct}
                exam={draft.startDate && draft.endDate ? { startDate: draft.startDate, endDate: draft.endDate } : undefined}
                dayLabel={day}
                withMarks={withMarks ?? new Set()}
                copySource={sourceExam && draft.grades.length > 0 ? { name: sourceExam.examName, onCopy: copyPapers, busy: copying } : undefined}
              />
            )}
            {scheduled && withMarks === null && <p role="status" className="text-xs text-[rgb(var(--text-tertiary))]">{k('papers.checkingMarks')}</p>}
            {rules.checks.find((c) => c.id === 'papers')?.status !== 'ok' && draft.grades.length > 0 && draft.papers.length > 0 && (
              <p className="text-sm text-[rgb(var(--state-warning-fg))]">{k('papers.uncovered')}</p>
            )}
          </FormStep>

          <FormStep id="sec-notes" number={6} title={k('steps.notes.title')} description={k('steps.notes.description')} optionalLabel={k('optional')}>
            <label htmlFor="exam-notes" className="sr-only">{k('steps.notes.title')}</label>
            <Textarea id="exam-notes" rows={3} maxLength={2000} value={draft.description} placeholder={k('notesPlaceholder')} onChange={(e) => set({ description: e.target.value })} />
          </FormStep>

          {canDelete && (
            <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-[rgb(var(--state-danger-border)/0.5)] bg-[rgb(var(--background-secondary))] p-5">
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-[rgb(var(--text-primary))]">{k('danger.title')}</h3>
                <p className="text-sm text-[rgb(var(--text-secondary))]">{k('danger.body')}</p>
              </div>
              <Button type="button" variant="danger" onClick={() => setAskDelete(true)}>
                {t('examModule.confirm.delete.cta')}
              </Button>
            </section>
          )}
        </GuidedFormLayout>
      </form>

      <ConfirmSheet
        open={askDiscard || blocker.status === 'blocked'}
        title={t('examModule.confirm.discard.title')}
        body={t('examModule.confirm.discard.body')}
        confirmLabel={t('examModule.confirm.discard.cta')}
        cancelLabel={t('examModule.confirm.discard.keep')}
        tone="danger"
        onConfirm={() => {
          if (blocker.status === 'blocked') blocker.proceed()
          else {
            initial.current = draft
            setAskDiscard(false)
            setTimeout(back, 0)
          }
        }}
        onCancel={() => {
          if (blocker.status === 'blocked') blocker.reset()
          setAskDiscard(false)
        }}
      />
      <ConfirmSheet
        open={askDelete}
        tone="danger"
        title={t('examModule.confirm.delete.title')}
        body={t('examModule.confirm.delete.body')}
        confirmLabel={t('examModule.confirm.delete.cta')}
        cancelLabel={t('examModule.confirm.cancel')}
        busy={deleteExam.isPending}
        onConfirm={() =>
          exam &&
          deleteExam.mutate(
            { examId: exam.examId, schoolId: ctx.schoolId },
            {
              onSuccess: () => {
                initial.current = draft
                setAskDelete(false)
                navigate({ to: '/exams', search: {} as never })
              },
            },
          )
        }
        onCancel={() => setAskDelete(false)}
      />
    </div>
  )
}

function dirtyDates(d: Pick<ExamDraft, 'startDate' | 'endDate'>, i: Pick<ExamDraft, 'startDate' | 'endDate'>): boolean {
  return d.startDate !== i.startDate || d.endDate !== i.endDate
}
