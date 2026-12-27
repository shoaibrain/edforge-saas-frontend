/**
 * Create and edit exam as a full page (4 steps):
 * 1. Kind of exam & term (plain type names with coloured icons)
 * 2. Who is sitting (layout cards: Whole school / Grade group / One grade + student counts)
 * 3. Name & dates (auto-filled name from term, type & grades until edited; calendar & overlap warnings)
 * 4. Papers, timetable & notes (pre-filled grid by grade band, search, presets, bulk apply, timetable preview)
 */
import { readDomainCode } from '@edforge/api-client/errors'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useBlocker, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { setupWarningText } from './setupWarnings'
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
  cn,
  type CheckItem,
  type ErrorSummaryItem,
  type FormStepState,
} from '@edforge/ui'
import { Input, Textarea } from '@edforge/ui/forms'
import { formatSchoolDate, schoolDateRangeParts } from '@edforge/date-utils'
import { ArrowLeft, Award, BookOpen, Calendar, CalendarDays, ClipboardCheck, FileCheck2, Layers, School, UserCheck, Users } from 'lucide-react'
import { ExamStatusChip } from '../ExamStatusChip'
import { ExamPolicyField } from './ExamPolicyField'
import { ExamGradePicker } from './ExamGradePicker'
import { PapersEditor } from './PapersEditor'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import { useSchoolCalendarRange } from '../../../hooks/useDayStatus'
import { examKeys, useDeleteExam } from '../../../hooks/useExams'
import { examCourseKeys } from '../../../hooks/useExamCourses'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { defaultTerm, examDays, examLength, findOverlaps, termById } from '../../../lib/exams/dates'
import { archetypePassPct, examGradeGroups, gradeListLabel } from '../../../lib/exams/grades'
import { suggestExamName } from '../../../lib/exams/name'
import {
  diffPapers,
  sameComponents,
  eligibleCourses,
  paperDraftFromCourse,
  paperDraftFromSaved,
  papersFromSource,
  paperTotals,
  pickCopySource,
  sittingOf,
  type PaperDraft,
} from '../../../lib/exams/papers'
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
  type ExamCourseWarning,
} from '../../../services/academics.service'
import { useAcademicsI18n } from '../../../lib/i18n'

/** Papers that did not save on create: their errors and typed values, taken up once by the edit page it lands on. */
const pendingFailures = new Map<string, { errors: ErrorSummaryItem[]; papers: PaperDraft[] }>()

type LayoutMode = 'whole' | 'group' | 'one'

const TYPE_HUE: Record<string, 'teal' | 'blue' | 'orange' | 'violet'> = {
  unit_test: 'teal',
  monthly_test: 'teal',
  terminal: 'blue',
  send_up: 'orange',
  pre_board: 'orange',
  final: 'violet',
}

const TYPE_ICON: Record<string, typeof ClipboardCheck> = {
  unit_test: ClipboardCheck,
  monthly_test: Calendar,
  terminal: BookOpen,
  send_up: FileCheck2,
  pre_board: Layers,
  final: Award,
}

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

  const initialTerm = termById(ctx.terms, exam?.termId)?.id ?? exam?.termId ?? (prefill?.term && ctx.terms.some((tm) => tm.id === prefill.term) ? prefill.term : defaultTerm(ctx.terms, ctx.today)?.id) ?? ''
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
  const [draft, setDraft] = useState(() => {
    const unsaved = (exam && pendingFailures.get(exam.examId)?.papers) || []
    const added = unsaved.filter((p) => !savedPapers.some((s) => s.courseId === p.courseId))
    return added.length ? { ...initial.current, papers: [...initial.current.papers, ...added] } : initial.current
  })
  // What this form was loaded from, moved on by its own saves, so a second Save is not taken for someone else's change.
  const loaded = useRef({ version: exam?.version, gradingPolicyId: exam?.gradingPolicyId ?? null })
  const [nameEdited, setNameEdited] = useState(isEdit)
  const [layout, setLayout] = useState<LayoutMode>(() => {
    const g = exam?.gradeLevels ?? []
    if (g.length === 1) return 'one'
    if (g.length > 0 && g.length === ctx.gradeChoices.length) return 'whole'
    return 'group'
  })
  const untickedRef = useRef<Set<string>>(new Set())
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [serverErrors, setServerErrors] = useState<ErrorSummaryItem[]>(() => (exam ? (pendingFailures.get(exam.examId)?.errors ?? []) : []))
  const [serverWarnings, setServerWarnings] = useState<Map<string, ExamCourseWarning[]>>(() => new Map())

  const announceSetupWarnings = (warnings: ExamResponseDto['warnings']) => {
    const text = setupWarningText(warnings, (key, options) => k(key, options))
    if (text) toast.warning(text)
  }
  const [askDiscard, setAskDiscard] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const [copying, setCopying] = useState(false)
  const deleteExam = useDeleteExam()

  useEffect(() => {
    if (exam) pendingFailures.delete(exam.examId)
  }, [exam])

  // Course grades arrive after the papers: fill them in once (a no-op returns the same draft).
  useEffect(() => {
    if (courses.length === 0) return
    const fill = (papers: PaperDraft[]) =>
      papers.map((p) => {
        if (p.courseGrades.length) return p
        const c = courses.find((x) => x.courseId === p.courseId)
        return c ? { ...p, courseGrades: c.gradeLevels ?? [], courseCredits: c.credits } : p
      })
    setDraft((d) => {
      const papers = fill(d.papers)
      if (papers.every((p, i) => p === d.papers[i])) return d
      initial.current = { ...initial.current, papers: fill(initial.current.papers) }
      return { ...d, papers }
    })
  }, [courses])

  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }))
  const term = ctx.terms.find((tm) => tm.id === draft.termId)
  const [gradingPolicyId, setGradingPolicyId] = useState<string | null>(exam?.gradingPolicyId ?? null)
  const duplicate = yearExams.some((e) => e.examId !== exam?.examId && e.examName.trim().toLowerCase() === draft.name.trim().toLowerCase())
  const nameLength = draft.name.trim().length
  const nameLong = nameLength > 200
  const rules = formRules(draft, { term, pattern: ctx.pattern, hasDefaultPolicy: !ctx.policyMissing, duplicateName: duplicate })
  const dp = dateProblem(draft, term)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial.current)

  const blocker = useBlocker({ shouldBlockFn: () => dirty && !saving, withResolver: true, enableBeforeUnload: () => dirty && !saving })

  const typeLabel = (type: string) => t(`examModule.types.${type}`)
  const day = (d: string) => (d ? formatSchoolDate(d, 'medium', { calendar: ctx.calendar, language: ctx.lang }) : '—')
  const otherCal = (d: string) => (d && ctx.bs ? formatSchoolDate(d, 'medium', { calendar: 'gregorian', language: ctx.lang }) : '')
  const gl = (codes: readonly string[]) => gradeListLabel(codes, ctx.gradeOrder, ctx.gradeLabel)

  const allSchoolGradeValues = useMemo(() => ctx.gradeChoices.map((g) => g.value), [ctx.gradeChoices])
  const isWholeSchool = allSchoolGradeValues.length > 0 && draft.grades.length === allSchoolGradeValues.length

  const ordinals = ['1', '2', '3', '4'].map((n) => t(`examModule.ordinals.${n}`))
  const termTypeCount = useMemo(
    () => yearExams.filter((e) => e.examId !== exam?.examId && termById(ctx.terms, e.termId)?.id === draft.termId && e.examType === draft.type).length,
    [yearExams, exam?.examId, draft.termId, draft.type, ctx.terms],
  )
  const gradeSuffix = useMemo(() => {
    if (draft.grades.length === 0 || isWholeSchool) return ''
    const label = gl(draft.grades)
    return draft.grades.length === 1 ? k('nameGradeSingle', { grade: label }) : k('nameGradesMulti', { grades: label })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.grades, isWholeSchool, ctx.gradeOrder])

  const suggestion = suggestExamName({
    type: draft.type,
    term,
    yearLabel: ctx.yearLabel,
    existing: yearExams.filter((e) => e.examId !== exam?.examId).map((e) => e.examName),
    words: { ordinals, typeLabel: t(`examModule.typeLabels.${draft.type}`) },
    gradeSuffix,
    isWholeSchool,
    termTypeCount,
  })

  // Auto-fill exam name on create until the admin manually edits it.
  useEffect(() => {
    if (isEdit || nameEdited || !suggestion) return
    setDraft((d) => (d.name === suggestion ? d : { ...d, name: suggestion }))
  }, [isEdit, nameEdited, suggestion])

  // On create, pre-add all eligible courses for the chosen grades (unless the user unticked them).
  useEffect(() => {
    if (isEdit || courses.length === 0) return
    setDraft((d) => {
      if (d.grades.length === 0) {
        return d.papers.length === 0 ? d : { ...d, papers: [] }
      }
      const nextEligible = eligibleCourses(courses, d.grades, [])
      const eligibleIds = new Set(nextEligible.map((e) => e.course.courseId))
      const kept = d.papers.filter((p) => eligibleIds.has(p.courseId))
      const keptIds = new Set(kept.map((p) => p.courseId))
      const added = nextEligible
        .filter((e) => !keptIds.has(e.course.courseId) && !untickedRef.current.has(e.course.courseId))
        .map((e) => paperDraftFromCourse(e.course, passPct))
      if (kept.length === d.papers.length && added.length === 0) return d
      return { ...d, papers: [...kept, ...added] }
    })
  }, [isEdit, courses, draft.grades, passPct])

  const handlePapersChange = (next: PaperDraft[]) => {
    const nextIds = new Set(next.map((p) => p.courseId))
    for (const p of draft.papers) {
      if (!nextIds.has(p.courseId)) untickedRef.current.add(p.courseId)
    }
    for (const p of next) untickedRef.current.delete(p.courseId)
    set({ papers: next })
  }

  const calendarQuery = useSchoolCalendarRange(
    ctx.schoolId,
    draft.startDate,
    draft.endDate,
    !!ctx.schoolId && !!draft.startDate && !!draft.endDate && !dp,
  )
  const calendarDays = calendarQuery.data
  const nonSchoolExamDays = useMemo(() => {
    if (!calendarDays || calendarDays.size === 0 || !draft.startDate || !draft.endDate || dp) return { closedCount: 0, totalDays: 0, allClosed: false }
    const days = examDays(draft.startDate, draft.endDate)
    const closedCount = days.filter((d) => calendarDays.get(d)?.isInstructionalDay === false).length
    return { closedCount, totalDays: days.length, allClosed: days.length > 0 && closedCount === days.length }
  }, [calendarDays, draft.startDate, draft.endDate, dp])

  const overlaps = findOverlaps({ examId: exam?.examId, startDate: draft.startDate, endDate: draft.endDate, gradeLevels: draft.grades }, yearExams)
  const secondFinal = draft.type === 'final' && yearExams.some((e) => e.examId !== exam?.examId && e.examType === 'final' && (e.gradeLevels ?? []).some((g) => draft.grades.includes(g)))
  const eligible = eligibleCourses(courses, draft.grades, draft.papers)
  const sourceExam = mode === 'create' ? (prefill?.copyFrom ? yearExams.find((e) => e.examId === prefill.copyFrom) : pickCopySource(yearExams, draft.grades, draft.type, exam?.examId)) : undefined

  const selectedStudentsCount = useMemo(() => {
    if (!ctx.studentsByGrade) return null
    return draft.grades.reduce((sum, g) => sum + (ctx.studentsByGrade?.[g] ?? 0), 0)
  }, [ctx.studentsByGrade, draft.grades])

  const totalSchoolStudents = useMemo(() => {
    if (!ctx.studentsByGrade) return null
    return allSchoolGradeValues.reduce((sum, g) => sum + (ctx.studentsByGrade?.[g] ?? 0), 0)
  }, [ctx.studentsByGrade, allSchoolGradeValues])

  const gradeGroups = useMemo(() => examGradeGroups(ctx.gradeChoices), [ctx.gradeChoices])
  const archetypeKey = ctx.archetype === 'PABSON' ? 'PABSON' : 'GENERIC'

  const handleLayoutChange = (nextLayout: LayoutMode) => {
    setLayout(nextLayout)
    if (nextLayout === 'whole') {
      set({ grades: allSchoolGradeValues })
    } else if (nextLayout === 'one' && draft.grades.length > 1) {
      set({ grades: draft.grades.slice(0, 1) })
    }
  }

  const handleGradesChange = (nextGrades: string[]) => {
    if (layout === 'one' && nextGrades.length > 1) {
      const added = nextGrades.find((g) => !draft.grades.includes(g))
      set({ grades: added ? [added] : nextGrades.slice(-1) })
      return
    }
    if (nextGrades.length === allSchoolGradeValues.length && allSchoolGradeValues.length > 1) setLayout('whole')
    else if (nextGrades.length === 1 && layout === 'whole') setLayout('one')
    else if (nextGrades.length > 1 && layout === 'whole') setLayout('group')
    set({ grades: nextGrades })
  }

  const copyPapers = async () => {
    if (!sourceExam) return
    setCopying(true)
    try {
      const src = await getExamCourses(sourceExam.examId, ctx.schoolId)
      const copied = papersFromSource(src.items, eligible, passPct)
      handlePapersChange([...draft.papers, ...copied])
      toast.success(k('papers.copied', { count: copied.length }))
    } catch (error) {
      toast.error(parseApiError(error).message)
    } finally {
      setCopying(false)
    }
  }

  const wizard = !isEdit
  const STEPS = 4
  const [active, setActive] = useState(1)
  const stepProps = (n: number, summary: ReactNode) => ({
    collapsed: wizard && active !== n,
    summary,
    onOpen: () => setActive(n),
    editLabel: k('wizard.change'),
  })
  const step = (ids: string[]): FormStepState => {
    const cs = rules.checks.filter((c) => ids.includes(c.id))
    if (tried && cs.some((c) => c.status === 'error')) return 'error'
    return cs.every((c) => c.status === 'ok') ? 'done' : 'idle'
  }
  useEffect(() => {
    if (!wizard || !tried) return
    const groups: string[][] = [['type', 'policy'], ['grades'], ['name', 'dates'], ['papers', 'parts']]
    const first = groups.findIndex((ids) => rules.checks.some((c) => ids.includes(c.id) && c.status === 'error'))
    if (first >= 0) setActive(first + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tried])
  const errorItems: ErrorSummaryItem[] = tried
    ? [
        ...(!draft.type || !ctx.pattern.includes(draft.type) ? [{ fieldId: 'sec-type', message: k('errors.type') }] : []),
        ...(draft.grades.length === 0 ? [{ fieldId: 'sec-grades', message: k('errors.grades') }] : []),
        ...(nameLength < 2 ? [{ fieldId: 'exam-name', message: k('errors.name') }] : nameLong ? [{ fieldId: 'exam-name', message: k('errors.nameLong', { value: formatNumber(nameLength) }) }] : []),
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
  const reasonOf = (error: unknown) => {
    const parsed = parseApiError(error)
    const code = parsed.code ?? readDomainCode(error)
    const known = code ? t(`examModule.errors.${code}`, { defaultValue: '' }) : ''
    return known || parsed.message
  }
  const examError = (error: unknown) => setServerErrors([{ fieldId: 'sec-type', message: reasonOf(error) }])
  /** A paper that now exists is updated by the next Save, not created again. */
  const keepId = (key: string, examCourseId: string) =>
    setDraft((d) => ({ ...d, papers: d.papers.map((p) => (p.key === key ? { ...p, examCourseId } : p)) }))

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
        ...(gradingPolicyId ? { gradingPolicyId } : {}),
      })
      const failures: ErrorSummaryItem[] = []
      const unsaved: PaperDraft[] = []
      const warningsMap = new Map<string, ExamCourseWarning[]>()
      await mapLimit(draft.papers, 3, async (p) => {
        try {
          const res = await createExamCourse(created.examId, papersPayload(p))
          if (res.warnings?.length) warningsMap.set(p.courseId, res.warnings)
        } catch (error) {
          failures.push(failureItem(p, error))
          unsaved.push(p)
        }
      })
      if (warningsMap.size > 0) setServerWarnings(warningsMap)
      if (failures.length) {
        pendingFailures.set(created.examId, { errors: failures, papers: unsaved })
        toast.error(k('saved.partial', { count: failures.length }))
        await finish(created.examId, 'edit')
        return
      }
      let opened = false
      if (schedule) {
        // The exam exists now: a refusal here must not leave the create form, where Save would make a second one.
        try {
          await transitionExamStatus(created.examId, ctx.schoolId, 'scheduled')
          opened = true
        } catch (error) {
          toast.error(reasonOf(error))
        }
      }
      toast.success(opened ? k('saved.scheduled') : k('saved.draft'))
      announceSetupWarnings(created.warnings)
      if (warningsMap.size > 0) toast.warning(k('saved.warnings', { count: warningsMap.size }))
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
      if (fresh.version !== loaded.current.version) {
        setConflict(true)
        return
      }
      const data: UpdateExamDto = {}
      const i0 = initial.current
      if (draft.name.trim() !== i0.name) data.examName = draft.name.trim()
      if (draft.startDate !== i0.startDate) data.startDate = draft.startDate
      if (draft.endDate !== i0.endDate) data.endDate = draft.endDate
      if (draft.description.trim() !== i0.description.trim() && draft.description.trim()) data.description = draft.description.trim()
      if (gradingPolicyId !== loaded.current.gradingPolicyId) {
        data.gradingPolicyId = gradingPolicyId
      }
      if (exam.status === 'draft') {
        if (draft.type !== i0.type) data.examType = draft.type as UpdateExamDto['examType']
        if (JSON.stringify(draft.grades) !== JSON.stringify(i0.grades)) data.gradeLevels = draft.grades
      }
      const stranded = new Set(
        data.startDate !== undefined || data.endDate !== undefined
          ? savedPapers.filter((p) => { const d = sittingOf(p).sittingDate; return !!d && (d < draft.startDate || d > draft.endDate) }).map((p) => p.examCourseId)
          : [],
      )
      for (const id of stranded) await updateExamCourse(exam.examId, id, ctx.schoolId, { sittingDate: null, startTime: null, endTime: null } as unknown as UpdateExamCourseDto)
      const updated = Object.keys(data).length ? await updateExam(exam.examId, ctx.schoolId, data) : undefined
      if (updated) {
        loaded.current = { version: updated.version, gradingPolicyId }
        const { name, type, grades, startDate, endDate, description } = draft
        initial.current = { ...initial.current, name, type, grades, startDate, endDate, description }
      }
      const base = savedPapers.map((p) => (stranded.has(p.examCourseId) ? { ...p, sittingDate: undefined, startTime: undefined, endTime: undefined } : p))
      const diff = diffPapers(base, draft.papers)
      const failures: ErrorSummaryItem[] = []
      const warningsMap = new Map<string, ExamCourseWarning[]>()
      await mapLimit(diff.create, 3, async (p) => {
        try {
          const res = await createExamCourse(exam.examId, papersPayload(p))
          keepId(p.key, res.examCourseId)
          if (res.warnings?.length) warningsMap.set(p.courseId, res.warnings)
        } catch (error) {
          failures.push(failureItem(p, error))
        }
      })
      for (const u of diff.update) {
        try {
          const res = await updateExamCourse(exam.examId, u.examCourseId, ctx.schoolId, u.data as UpdateExamCourseDto)
          if (res.warnings?.length) warningsMap.set(u.draft.courseId, res.warnings)
          // A server that can't change parts answers success and drops them: put the totals back and say so.
          if (u.data.components !== undefined && !sameComponents(res.components, u.data.components)) {
            const old = base.find((p) => p.examCourseId === u.examCourseId)
            if (old && (u.data.maxMarks !== undefined || u.data.passingMarks !== undefined)) {
              await updateExamCourse(exam.examId, u.examCourseId, ctx.schoolId, { maxMarks: old.maxMarks, passingMarks: old.passingMarks })
            }
            failures.push({ fieldId: 'sec-subjects', message: k('errors.paperFailed', { course: u.draft.courseName, reason: k('errors.partsNotSaved') }) })
          }
        } catch (error) {
          failures.push(failureItem(u.draft, error))
        }
      }
      for (const old of diff.remove) {
        try {
          await deleteExamCourse(exam.examId, old.examCourseId, ctx.schoolId)
        } catch (error) {
          failures.push({ fieldId: 'sec-subjects', message: k('errors.paperFailed', { course: old.courseName ?? old.courseCode ?? '', reason: reasonOf(error) }) })
        }
      }
      if (warningsMap.size > 0) setServerWarnings(warningsMap)
      if (failures.length) {
        setServerErrors(failures)
        await queryClient.invalidateQueries({ queryKey: examCourseKeys.list(exam.examId) })
        await queryClient.invalidateQueries({ queryKey: examKeys.all, refetchType: 'none' })
        return
      }
      toast.success(k('saved.changes'))
      announceSetupWarnings(updated?.warnings)
      if (warningsMap.size > 0) toast.warning(k('saved.warnings', { count: warningsMap.size }))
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
        className={cn('mt-6', wizard && 'pb-24 lg:pb-0')}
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
                  <span>
                    {draft.grades.length ? k('rail.grades', { grades: gl(draft.grades) }) : k('rail.noGrades')}
                    {selectedStudentsCount !== null && draft.grades.length > 0
                      ? ` · ${k('grades.studentCount', { count: selectedStudentsCount, value: formatNumber(selectedStudentsCount) })}`
                      : ''}
                  </span>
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
                  <Button
                    type="submit"
                    variant={!wizard || active === STEPS ? 'primary' : 'outline'}
                    // On a narrow screen the step bar holds Save at the last step.
                    className={wizard && active === STEPS ? 'max-lg:hidden' : undefined}
                    isLoading={saving}
                    disabled={saving}
                  >
                    {isEdit ? k('rail.saveChanges') : k('rail.saveDraft')}
                  </Button>
                  {!isEdit && ctx.perms.transition && (
                    <Button type="button" variant="outline" disabled={saving || rules.scheduleBlocked} aria-describedby={rules.scheduleBlocked ? scheduleReasonId : undefined} onClick={() => saveCreate(true)}>
                      {k('rail.openForMarks')}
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

          {/* Step 1: What and when (Type & Term) */}
          <FormStep id="sec-type" number={1} icon={ClipboardCheck} iconHue="violet" {...stepProps(1, [draft.type ? typeLabel(draft.type) : null, term?.name].filter(Boolean).join(' · ') || '—')} title={k('steps.type.title')} description={k('steps.type.description')} state={step(['type', 'policy'])} stateLabels={{ done: t('examModule.checks.statusLabels.ok'), error: t('examModule.checks.statusLabels.error') }}>
            {scheduled ? (
              <LockedValue label={k('fields.type')} value={typeLabel(draft.type)} reason={k('locks.type')} />
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                  {k('fields.type')} <span className="text-xs font-normal text-[rgb(var(--text-tertiary))]">{ctx.archetype ? k('pattern', { archetype: ctx.archetype }) : k('allTypes')}</span>
                </p>
                <OptionCardGroup
                  shape="pill"
                  label={k('fields.type')}
                  value={draft.type}
                  onChange={(type) => set({ type })}
                  options={ctx.pattern.map((type) => {
                    return {
                      value: type,
                      title: typeLabel(type),
                      hint: t(`examModule.typeHints.${type}`),
                      icon: TYPE_ICON[type] ?? ClipboardCheck,
                      iconHue: TYPE_HUE[type] ?? 'teal',
                    }
                  })}
                />
                {draft.type === 'final' && <InlineAlert variant="info">{k('finalNote')}</InlineAlert>}
                {secondFinal && <InlineAlert variant="warning">{k('secondFinal')}</InlineAlert>}
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              <LockedValue label={k('fields.year')} value={k('yearValue', { year: ctx.yearLabel })} reason={k('locks.year')} />
              {ctx.policy && (!isEdit || exam?.status === 'draft' || exam?.status === 'scheduled') ? (
                <ExamPolicyField
                  schoolId={ctx.schoolId}
                  label={k('fields.policy')}
                  schoolDefaultLabel={k('policyDefault', { name: ctx.policy.policyName })}
                  schoolDefaultHint={k('policyNote')}
                  value={gradingPolicyId}
                  onChange={setGradingPolicyId}
                />
              ) : ctx.policy ? (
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
                  shape="pill"
                  label={k('fields.term')}
                  value={draft.termId}
                  onChange={(termId) => {
                    const next = ctx.terms.find((tm) => tm.id === termId)
                    set({ termId, ...(next?.examStartDate && next.examEndDate && !dirtyDates(draft, initial.current) ? { startDate: next.examStartDate, endDate: next.examEndDate } : {}) })
                  }}
                  options={ctx.terms.map((tm) => {
                    const r = schoolDateRangeParts(tm.startDate, tm.endDate, 'monthDay', { calendar: ctx.calendar, language: ctx.lang, secondary: true })
                    return { value: tm.id, title: tm.name, icon: Calendar, iconHue: 'gold' as const, hint: r ? [r.primary, r.secondary].filter(Boolean).join(' · ') : '' }
                  })}
                />
                <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('termHelp')}</p>
              </div>
            )}
          </FormStep>

          {/* Step 2: Who is sitting (Layout cards + Grades with student counts) */}
          <FormStep id="sec-grades" number={2} icon={Users} iconHue="blue" {...stepProps(2, draft.grades.length ? gl(draft.grades) : '—')} title={k('steps.grades.title')} description={k('steps.grades.description')} state={step(['grades'])} stateLabels={{ done: t('examModule.checks.statusLabels.ok'), error: t('examModule.checks.statusLabels.error') }}>
            {!scheduled && ctx.gradeChoices.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium text-[rgb(var(--text-primary))]">{k('layout.label')}</p>
                <OptionCardGroup
                  shape="pill"
                  label={k('layout.label')}
                  value={layout}
                  onChange={(v) => handleLayoutChange(v as LayoutMode)}
                  options={[
                    {
                      value: 'whole',
                      title: k('layout.wholeTitle'),
                      hint: totalSchoolStudents !== null
                        ? k('layout.wholeHintCount', { grades: allSchoolGradeValues.length, students: formatNumber(totalSchoolStudents) })
                        : k('layout.wholeHint', { grades: allSchoolGradeValues.length }),
                      icon: School,
                      iconHue: 'teal',
                    },
                    {
                      value: 'group',
                      title: k('layout.groupTitle'),
                      hint: k('layout.groupHint'),
                      icon: Layers,
                      iconHue: 'blue',
                    },
                    {
                      value: 'one',
                      title: k('layout.oneTitle'),
                      hint: k('layout.oneHint'),
                      icon: UserCheck,
                      iconHue: 'violet',
                    },
                  ]}
                />
                {layout === 'group' && gradeGroups.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs font-medium text-[rgb(var(--text-tertiary))]">{k('layout.quickGroups')}</span>
                    {gradeGroups.map(({ group, choices }) => {
                      const vals = choices.map((c) => c.value)
                      const active = vals.every((v) => draft.grades.includes(v)) && draft.grades.length === vals.length
                      const count = ctx.studentsByGrade ? vals.reduce((s, v) => s + (ctx.studentsByGrade?.[v] ?? 0), 0) : null
                      return (
                        <button
                          key={group}
                          type="button"
                          onClick={() => set({ grades: vals })}
                          className={cn(
                            'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                            active
                              ? 'border-[rgb(var(--tint-border))] bg-[rgb(var(--tint-bg))] text-[rgb(var(--tint-ink))]'
                              : 'border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]',
                          )}
                        >
                          {t(`examModule.form.gradeGroups.${archetypeKey}.${group}`)}
                          {count !== null && count > 0 ? ` (${formatNumber(count)})` : ''}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {ctx.gradeChoices.length === 0 && !ctx.gradesLoading ? (
              <InlineAlert variant="warning" title={k('noGradesTitle')}>
                {k('noGradesBody')}
              </InlineAlert>
            ) : (
              <ExamGradePicker
                choices={ctx.gradeChoices}
                value={draft.grades}
                onChange={handleGradesChange}
                archetype={ctx.archetype}
                studentsByGrade={ctx.studentsByGrade}
                locked={scheduled}
                invalid={tried && draft.grades.length === 0}
              />
            )}
            {draft.grades.length > 0 && !scheduled && (
              <p className="text-sm text-[rgb(var(--text-secondary))]">
                {k('gradesChosen', { grades: gl(draft.grades) })}
                {selectedStudentsCount !== null && ` · ${k('grades.studentCount', { count: selectedStudentsCount, value: formatNumber(selectedStudentsCount) })}`}
              </p>
            )}
          </FormStep>

          {/* Step 3: Name & Dates */}
          <FormStep id="sec-name" number={3} icon={CalendarDays} iconHue="gold" {...stepProps(3, [draft.name.trim(), range?.primary].filter(Boolean).join(' · ') || '—')} title={k('steps.nameDates.title')} description={k('steps.nameDates.description', { term: term?.name ?? '' })} state={step(['name', 'dates'])} stateLabels={{ done: t('examModule.checks.statusLabels.ok'), error: t('examModule.checks.statusLabels.error') }}>
            <div className="flex flex-col gap-1">
              <label htmlFor="exam-name" className="text-sm font-medium text-[rgb(var(--text-primary))]">
                {k('fields.name')} <span aria-hidden="true" className="text-[rgb(var(--state-danger-fg))]">*</span>
              </label>
              <Input
                id="exam-name"
                value={draft.name}
                invalid={(tried && nameLength < 2) || nameLong}
                aria-describedby="exam-name-help"
                onChange={(e) => {
                  setNameEdited(true)
                  set({ name: e.target.value })
                }}
              />
              <p id="exam-name-help" className="text-xs text-[rgb(var(--text-secondary))]">
                {nameLong ? (
                  <span className="text-[rgb(var(--state-danger-fg))]">{k('errors.nameLong', { value: formatNumber(nameLength) })}</span>
                ) : tried && nameLength < 2 ? (
                  <span className="text-[rgb(var(--state-danger-fg))]">{k('errors.name')}</span>
                ) : (
                  k('nameHelp')
                )}{' '}
                {suggestion && suggestion !== draft.name && (
                  <button
                    type="button"
                    className="font-semibold text-[rgb(var(--tint-ink))] hover:underline"
                    onClick={() => {
                      setNameEdited(false)
                      set({ name: suggestion })
                    }}
                  >
                    {k('useSuggestion', { name: suggestion })}
                  </button>
                )}
              </p>
              {duplicate && <InlineAlert variant="warning">{k('duplicateName')}</InlineAlert>}
            </div>

            <div id="sec-dates" className="grid gap-4 pt-2 md:grid-cols-3">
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
            {term?.examStartDate && term.examEndDate && (draft.startDate !== term.examStartDate || draft.endDate !== term.examEndDate) && (
              <button
                type="button"
                className="min-h-11 self-start rounded-full border border-[rgb(var(--border-primary)/0.5)] px-4 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:border-[rgb(var(--tint))]"
                onClick={() => set({ startDate: term.examStartDate!, endDate: term.examEndDate! })}
              >
                {k('useTermWindow', { range: schoolDateRangeParts(term.examStartDate, term.examEndDate, 'monthDay', { calendar: ctx.calendar, language: ctx.lang })?.primary ?? '' })}
              </button>
            )}
            {nonSchoolExamDays.allClosed && (
              <InlineAlert variant="warning">{k('allDaysClosedWarning')}</InlineAlert>
            )}
            {!nonSchoolExamDays.allClosed && nonSchoolExamDays.closedCount > 0 && (
              <InlineAlert variant="info">{k('someDaysClosedNote', { count: nonSchoolExamDays.closedCount })}</InlineAlert>
            )}
            {overlaps.length > 0 && <InlineAlert variant="warning">{k('overlap', { name: overlaps[0]?.examName ?? '', count: overlaps.length })}</InlineAlert>}
          </FormStep>

          {/* Step 4: Papers, timetable & notes */}
          <FormStep id="sec-subjects" number={4} icon={BookOpen} iconHue="teal" {...stepProps(4, k('rail.papers', { count: draft.papers.length, marks: formatNumber(totalMarks) }))} title={k('steps.papers.title')} description={k('steps.papers.description')} state={step(['papers', 'parts'])} stateLabels={{ done: t('examModule.checks.statusLabels.ok'), error: t('examModule.checks.statusLabels.error') }}>
            {coursesQuery.isLoading ? (
              <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('papers.loadingCourses')}</p>
            ) : (
              <PapersEditor
                papers={draft.papers}
                onChange={handlePapersChange}
                courses={courses}
                grades={draft.grades}
                gradeOrder={ctx.gradeOrder}
                gradeLabel={ctx.gradeLabel}
                archetype={ctx.archetype}
                passPct={passPct}
                policyName={ctx.policy?.policyName}
                exam={draft.startDate && draft.endDate ? { startDate: draft.startDate, endDate: draft.endDate } : undefined}
                dayLabel={day}
                calendarDays={calendarDays}
                shifts={ctx.shifts}
                serverWarnings={serverWarnings}
                withMarks={withMarks ?? new Set()}
                copySource={sourceExam && draft.grades.length > 0 ? { name: sourceExam.examName, onCopy: copyPapers, busy: copying } : undefined}
              />
            )}
            {scheduled && withMarks === null && <p role="status" className="text-xs text-[rgb(var(--text-tertiary))]">{k('papers.checkingMarks')}</p>}
            {rules.checks.find((c) => c.id === 'papers')?.status !== 'ok' && draft.grades.length > 0 && draft.papers.length > 0 && (
              <p className="text-sm text-[rgb(var(--state-warning-fg))]">{k('papers.uncovered')}</p>
            )}
            <div id="sec-notes" className="flex flex-col gap-1.5 border-t border-[rgb(var(--border-secondary))] pt-4">
              <label htmlFor="exam-notes" className="text-sm font-medium text-[rgb(var(--text-primary))]">
                {k('steps.notes.title')} <span className="text-xs font-normal text-[rgb(var(--text-tertiary))]">({k('optional')})</span>
              </label>
              <Textarea id="exam-notes" rows={3} maxLength={2000} value={draft.description} placeholder={k('notesPlaceholder')} onChange={(e) => set({ description: e.target.value })} />
            </div>
          </FormStep>

          {canDelete && (
            <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-[rgb(var(--state-danger-border)/0.5)] bg-[rgb(var(--background-secondary))] p-5">
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-[rgb(var(--text-primary))]">{k('danger.title')}</h3>
                <p className="text-sm text-[rgb(var(--text-secondary))]">{k('danger.body')}</p>
              </div>
              <Button type="button" variant="danger-text" onClick={() => setAskDelete(true)}>
                {t('examModule.confirm.delete.cta')}
              </Button>
            </section>
          )}
        </GuidedFormLayout>
        {wizard && (
          <div className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center gap-2 border-t border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-primary))] px-4 py-3 lg:static lg:mt-4 lg:justify-end lg:border-0 lg:bg-transparent lg:px-0 lg:py-0" data-testid="exam-dock">
            <span className="mr-auto text-sm font-semibold text-[rgb(var(--text-secondary))]">{k('wizard.progress', { n: active, total: STEPS })}</span>
            {active > 1 && (
              <Button type="button" variant="outline" className="min-h-11 rounded-full px-5" onClick={() => setActive(active - 1)}>
                {k('wizard.back')}
              </Button>
            )}
            {active < STEPS ? (
              // Its own node: reused as Save, the click that reached the last step would submit the form.
              <Button key="next" type="button" className="min-h-11 rounded-full px-6" onClick={() => setActive(active + 1)}>
                {k('wizard.next')}
              </Button>
            ) : (
              <Button key="save" type="submit" className="min-h-11 rounded-full px-6 lg:hidden" isLoading={saving} disabled={saving}>
                {k('rail.saveDraft')}
              </Button>
            )}
          </div>
        )}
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
