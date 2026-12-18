/**
 * Plan an exam (AC-13, `exams/new.html`): a task screen. The exam and its
 * term are suggested from the year's sequence of exam types, the grades are
 * those with courses, and "Add N papers from courses" fills the papers in
 * one tap: one subject per open school day from the first day, read from the
 * school calendar, so no paper falls on a holiday or a day off. A subject
 * moves to another day by drag or by its day list. The preview is the
 * routine families will get.
 *
 * Route trace: shell `academicsRoute` (/academics/$) → academics
 * `examCreateRoute` (/exams/new; /exams/plan redirects here) →
 * routes/exams/new.tsx → this page.
 */
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useBlocker, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CalendarCheck, CalendarDays, Check, Eye } from 'lucide-react'
import type { CourseResponseDto, ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { readDomainCode } from '@edforge/api-client/errors'
import { formatSchoolDate, schoolDateRangeParts } from '@edforge/date-utils'
import { Button, ConfirmSheet, DateInput, ErrorSummary, Sheet, StickySaveBar, cn, useIsPhone, useShellTaskBarShown, useTaskFrame, useMediaQuery, type ErrorSummaryItem } from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import type { SchoolCalendarDay } from '../../../hooks/useDayStatus'
import type { TermOfferings } from '../../../hooks/useTermOfferings'
import { examKeys } from '../../../hooks/useExams'
import { examCourseKeys } from '../../../hooks/useExamCourses'
import { archetypePassPct, gradeListLabel } from '../../../lib/exams/grades'
import { paperDraftFromCourse, paperTotals, type PaperDraft } from '../../../lib/exams/papers'
import { formRules } from '../../../lib/exams/readiness'
import { mapLimit } from '../../../lib/exams/paging'
import {
  gradesWithCourses,
  laySubjects,
  openDays,
  paperSpan,
  planCourses,
  planExamName,
  plannedPapers,
  previewGrades,
  skippedDays,
  subjectOrder,
  suggestFirstDay,
  termOfferedCourses,
  type SequenceStep,
} from '../../../lib/exams/plan-exam'
import { createExam, createExamCourse, parseApiError, transitionExamStatus } from '../../../services/academics.service'
import { getAcademicSubjectLabel } from '../../../schemas/course.form'
import { useAcademicsI18n } from '../../../lib/i18n'
import { PlanStep } from './PlanStep'
import { RoutinePaper } from './RoutinePaper'
import { PaperDays } from './PaperDays'

export interface PlanExamPageProps {
  ctx: ExamsContext
  yearExams: readonly ExamResponseDto[]
  courses: readonly CourseResponseDto[]
  offerings: TermOfferings | null
  calendar: ReadonlyMap<string, SchoolCalendarDay>
  suggestion: SequenceStep | null
  school: string
}

type Editing = 'exam' | 'dates' | null

export function PlanExamPage({ ctx, yearExams, courses, offerings, calendar, suggestion, school }: PlanExamPageProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.planExam.${key}`, o)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const phone = useIsPhone()
  const taskBar = useShellTaskBarShown()
  const desktopWide = useMediaQuery('(min-width: 1024px)')
  const wide = desktopWide && !taskBar
  const fmt = (o: Record<string, unknown>) => ({ calendar: ctx.calendar, language: ctx.lang, ...o })
  const monthDay = (d: string) => formatSchoolDate(d, 'monthDay', fmt({}))
  const weekday = (d: string, style: 'long' | 'short') => new Intl.DateTimeFormat(ctx.lang === 'ne' ? 'ne-NP' : 'en-US', { weekday: style, timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))

  const [type, setType] = useState(suggestion?.type ?? '')
  const [termId, setTermId] = useState(suggestion?.termId ?? '')
  const [name, setName] = useState<string | null>(null)
  const [grades, setGrades] = useState<string[] | null>(null)
  const [firstDay, setFirstDay] = useState<string | null>(null)
  const [added, setAdded] = useState(false)
  const [moves, setMoves] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState<Editing>(suggestion ? null : 'exam')
  const [preview, setPreview] = useState(false)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<ErrorSummaryItem[]>([])
  const [askDiscard, setAskDiscard] = useState(false)
  const created = useRef<ExamResponseDto | null>(null)
  const savedPapers = useRef(new Map<string, ExamCourseResponseDto>())
  const leaving = useRef(false)

  const term = ctx.terms.find((tm) => tm.id === termId)
  const typeLabel = (ty: string) => t(`examModule.typeLabels.${ty}`)
  const ordinals = ['1', '2', '3', '4'].map((n) => t(`examModule.ordinals.${n}`))
  const suggestedName = !type ? '' : planExamName({ type, term, existing: yearExams.map((e) => e.examName), typeLabel: typeLabel(type), ordinals, joined: (ty, tm) => k('nameJoined', { type: ty, term: tm }) })
  const examName = name ?? suggestedName
  const duplicate = yearExams.some((e) => e.examName.trim().toLowerCase() === examName.trim().toLowerCase())

  const offered = useMemo(() => (offerings ? termOfferedCourses(term, offerings.offerings, offerings.sessions) : null), [offerings, term])
  const pool = useMemo(() => planCourses(courses, offered), [courses, offered])
  const gradeOptions = useMemo(() => gradesWithCourses(pool, ctx.gradeOrder), [pool, ctx.gradeOrder])
  const noCourse = ctx.gradeOrder.filter((g) => !gradeOptions.includes(g))
  const chosen = grades ?? gradeOptions
  const gl = (codes: readonly string[]) => gradeListLabel(codes, ctx.gradeOrder, ctx.gradeLabel)

  const first = firstDay ?? suggestFirstDay(term, ctx.today, calendar) ?? (term ? (term.startDate > ctx.today ? term.startDate : ctx.today) : '')
  const subjects = useMemo(() => subjectOrder(pool.filter((c) => c.grades.some((g) => chosen.includes(g))), chosen), [pool, chosen])
  const open = useMemo(() => (first ? openDays(calendar, first, term?.endDate) : []), [calendar, first, term?.endDate])
  const dayOf = useMemo(() => {
    if (!added) return {}
    const kept = Object.fromEntries(Object.entries(moves).filter(([s, d]) => subjects.includes(s) && d >= first))
    const taken = new Set(Object.values(kept))
    return { ...laySubjects(subjects.filter((s) => !kept[s]), open.filter((d) => !taken.has(d))), ...kept }
  }, [added, moves, subjects, open, first])
  const papers = useMemo(() => plannedPapers(pool, chosen, dayOf), [pool, chosen, dayOf])
  const span = paperSpan(papers)
  const unplaced = added ? subjects.filter((s) => !dayOf[s]) : []
  const skipped = skippedDays(calendar, span.first, span.last)

  const passPct = archetypePassPct(ctx.archetype)
  const drafts: PaperDraft[] = useMemo(
    () =>
      papers.flatMap((p) => {
        const course = courses.find((c) => c.courseId === p.courseId)
        return course ? [{ ...paperDraftFromCourse(course, passPct), ...(p.date ? { sittingDate: p.date } : {}) }] : []
      }),
    [papers, courses, passPct],
  )
  const draft = { name: examName, type, termId, grades: chosen, startDate: span.first ?? first, endDate: span.last ?? first, papers: added ? drafts : [] }
  const rules = formRules(draft, { term, pattern: ctx.pattern, hasDefaultPolicy: !ctx.policyMissing, duplicateName: duplicate })
  const blocked = !type || !term || !added || unplaced.length > 0 || rules.scheduleBlocked
  const reason = !added ? k('notReady') : unplaced.length ? k('unplaced', { count: unplaced.length, term: term?.name ?? '' }) : rules.firstBlocking ? t(`examModule.checks.${rules.firstBlocking.key}`, rules.firstBlocking.values) : ''

  const dirty = added || name !== null || grades !== null || firstDay !== null || type !== (suggestion?.type ?? '') || termId !== (suggestion?.termId ?? '')
  const blocker = useBlocker({ shouldBlockFn: () => dirty && !saving && !leaving.current, withResolver: true, enableBeforeUnload: () => dirty && !saving && !leaving.current })
  const back = () => navigate({ to: '/exams', search: {} as never })
  const cancel = () => (dirty ? setAskDiscard(true) : void back())
  const shellBar = useTaskFrame({ title: k('title'), onCancel: cancel })

  const subjectLabel = (s: string) => getAcademicSubjectLabel(s)
  const range = span.first && span.last ? schoolDateRangeParts(span.first, span.last, 'monthDay', fmt({}))?.primary ?? '' : first ? monthDay(first) : ''
  const allOn = chosen.length === gradeOptions.length && gradeOptions.length > 0
  const gradesAnswer = chosen.length === 0 ? k('answer.noGrades') : allOn ? k('answer.allGrades', { count: chosen.length, value: formatNumber(chosen.length) }) : gl(chosen)

  const toggleGrade = (g: string) => setGrades(chosen.includes(g) ? chosen.filter((x) => x !== g) : gradeOptions.filter((x) => x === g || chosen.includes(x)))

  const skipSentence = (() => {
    if (skipped.length === 0) return ''
    const parts = skipped.map((d) => {
      const day = `${weekday(d.date, 'long')} ${monthDay(d.date)}`
      return d.name ? k('skip.named', { day, name: d.name }) : k('skip.off', { day })
    })
    const list = new Intl.ListFormat(ctx.lang === 'ne' ? 'ne' : 'en', { type: 'conjunction' }).format(parts)
    return k('skip.sentence', { count: skipped.length, list })
  })()

  const daysWithPapers = [...new Set(papers.map((p) => p.date).filter((d): d is string => !!d))].sort()
  const previewCols = previewGrades(papers, chosen, wide ? 3 : phone ? 3 : 6)
  const cell = (date: string, grade: string) =>
    papers
      .filter((p) => p.date === date && p.grades.includes(grade))
      .map((p) => subjectLabel(p.subject))
      .join(' · ')
  const routine = added && daysWithPapers.length > 0 && (
    <section aria-labelledby="plan-routine" className="flex flex-col gap-3">
      <h2 id="plan-routine" className="m-0 text-[0.8125rem] font-semibold leading-[1.125rem] text-text-secondary">{k('routine.heading')}</h2>
      <RoutinePaper
        school={school}
        title={k('routine.title', { exam: examName })}
        dateLabel={k('routine.date')}
        days={daysWithPapers.map((d) => ({ date: d, label: monthDay(d), weekday: weekday(d, 'short') }))}
        grades={previewCols.map((g) => ({ code: g, label: ctx.gradeLabel(g) }))}
        cell={cell}
        note={previewCols.length < chosen.length ? k('routine.shown', { shown: gl(previewCols), count: chosen.length, value: formatNumber(chosen.length) }) : undefined}
      />
    </section>
  )

  const payload = (p: PaperDraft) => {
    const tot = paperTotals(p)
    return {
      schoolId: ctx.schoolId,
      courseId: p.courseId,
      maxMarks: tot.maxMarks,
      passingMarks: tot.passingMarks,
      ...(p.creditHours !== undefined ? { creditHours: p.creditHours } : {}),
      ...(p.sittingDate ? { sittingDate: p.sittingDate } : {}),
    }
  }
  const message = (error: unknown) => {
    const parsed = parseApiError(error)
    const code = parsed.code ?? readDomainCode(error)
    return (code ? t(`examModule.errors.${code}`, { defaultValue: '' }) : '') || parsed.message
  }

  const save = async (schedule: boolean) => {
    setTried(true)
    if (schedule ? blocked : rules.saveBlocked) return
    setSaving(true)
    setErrors([])
    try {
      const exam =
        created.current ??
        (created.current = await createExam({
          examName: examName.trim(),
          schoolId: ctx.schoolId,
          academicYearId: ctx.academicYearId,
          termId,
          examType: type as ExamResponseDto['examType'],
          gradeLevels: chosen,
          startDate: draft.startDate,
          endDate: draft.endDate,
        }))
      const failures: ErrorSummaryItem[] = []
      await mapLimit(
        draft.papers.filter((p) => !savedPapers.current.has(p.courseId)),
        3,
        async (p) => {
          try {
            savedPapers.current.set(p.courseId, await createExamCourse(exam.examId, payload(p)))
          } catch (error) {
            failures.push({ fieldId: 'plan-papers', message: t('examModule.form.errors.paperFailed', { course: p.courseName, reason: message(error) }) })
          }
        },
      )
      if (failures.length) {
        setErrors(failures)
        toast.error(k('partial', { count: failures.length }))
        return
      }
      const latest = schedule ? await transitionExamStatus(exam.examId, ctx.schoolId, 'scheduled') : exam
      await queryClient.invalidateQueries({ queryKey: examKeys.all })
      queryClient.setQueryData(examKeys.detail(exam.examId, ctx.schoolId), latest)
      queryClient.setQueryData(examCourseKeys.list(exam.examId), { items: [...savedPapers.current.values()], hasMore: false })
      toast.success(schedule ? k('saved.scheduled') : k('saved.draft'))
      leaving.current = true
      void navigate({ to: '/exams/$examId', params: { examId: exam.examId }, search: {} as never })
    } catch (error) {
      setErrors([{ fieldId: 'plan-exam', message: message(error) }])
    } finally {
      setSaving(false)
    }
  }

  const count = added ? draft.papers.length : papers.length
  const primaryLabel = ctx.perms.transition ? k('schedule', { count, value: formatNumber(count) }) : k('keepDraft')
  const primary = () => void save(ctx.perms.transition)
  const reasonId = 'plan-schedule-reason'
  const change = (step: Editing) => (
    <button type="button" onClick={() => setEditing(editing === step ? null : step)} className="inline-flex min-h-8 items-center px-1 text-[0.8125rem] text-tint-ink underline underline-offset-2">
      {editing === step ? k('done') : k('change')}
    </button>
  )
  const sub = term ? k('termEnds', { term: term.name, date: monthDay(term.endDate) }) : ''

  const form = (
    <div className="flex flex-col gap-3">
      {errors.length > 0 && <ErrorSummary title={t('examModule.form.errors.summary', { count: errors.length })} errors={errors} />}
      <div id="plan-exam">
        <PlanStep
          id="plan-step-exam"
          n={1}
          title={k('steps.exam')}
          done={!!examName.trim() && !!type && !!term}
          compact={phone}
          answer={
            <span className="inline-flex flex-wrap items-center justify-end gap-x-1">
              <span>{type && term ? k('answer.exam', { name: examName, term: term.name }) : ''}</span> · {change('exam')}
            </span>
          }
        >
          {!suggestion && <p className="m-0 mb-3 text-sm text-text-secondary">{k('nothingNext')}</p>}
          {editing === 'exam' && (
            <div className="flex flex-col gap-4">
              <ChoiceRow label={k('fields.type')} value={type} options={ctx.pattern.map((p) => ({ value: p, label: typeLabel(p) }))} onChange={(v) => { setType(v); setName(null) }} />
              <ChoiceRow label={k('fields.term')} value={termId} options={ctx.terms.map((tm) => ({ value: tm.id, label: tm.name }))} onChange={(v) => { setTermId(v); setFirstDay(null); setMoves({}) }} />
              <div className="flex flex-col gap-1">
                <label htmlFor="plan-name" className="text-sm font-medium text-text-primary">{k('fields.name')}</label>
                <Input id="plan-name" value={examName} invalid={tried && examName.trim().length < 2} onChange={(e) => setName(e.target.value)} />
                {name !== null && name !== suggestedName && (
                  <button type="button" className="self-start text-[0.8125rem] font-semibold text-tint-ink hover:underline" onClick={() => setName(null)}>
                    {k('useSuggestion', { name: suggestedName })}
                  </button>
                )}
              </div>
            </div>
          )}
          {duplicate && <p className="m-0 mt-2 text-[0.8125rem] text-state-warning-fg">{k('duplicate')}</p>}
        </PlanStep>
      </div>

      <PlanStep id="plan-step-classes" n={2} title={k('steps.classes')} done={chosen.length > 0} compact={phone} answer={gradesAnswer}>
        <div role="group" aria-label={k('fields.grades')} className="flex flex-wrap gap-2">
          {gradeOptions.map((g) => {
            const on = chosen.includes(g)
            return (
              <button
                key={g}
                type="button"
                aria-pressed={on}
                aria-label={ctx.gradeLabel(g)}
                onClick={() => toggleGrade(g)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full pl-3.5 pr-3 text-sm font-medium transition-colors',
                  phone || taskBar ? 'h-11' : 'h-9',
                  on ? 'bg-tint-soft text-tint-ink' : 'bg-background-tertiary text-text-primary',
                )}
              >
                {on && <Check aria-hidden="true" className="h-4 w-4" />}
                {g}
              </button>
            )
          })}
        </div>
        {noCourse.length > 0 && <p className="m-0 mt-2.5 text-[0.8125rem] text-text-secondary">{k('noCourses', { count: noCourse.length, grades: new Intl.ListFormat(ctx.lang === 'ne' ? 'ne' : 'en', { type: 'conjunction' }).format(noCourse.map(ctx.gradeLabel)) })}</p>}
      </PlanStep>

      <PlanStep
        id="plan-step-dates"
        n={3}
        title={k('steps.dates')}
        done={!!first}
        compact={phone}
        answer={
          <span className="inline-flex flex-wrap items-center justify-end gap-x-1">
            <span>{range}</span> · {change('dates')}
          </span>
        }
      >
        {editing === 'dates' && (
          <div className="mb-3 max-w-xs">
            <DateInput
              id="plan-first-day"
              label={k('fields.first')}
              calendarSystem={ctx.calendar}
              value={first}
              max={term?.endDate}
              today={first || ctx.today}
              onChange={(v) => {
                setFirstDay(v)
                setMoves({})
              }}
            />
          </div>
        )}
        {skipSentence ? (
          <div role="note" className="flex items-start gap-3 rounded-[var(--radius-md)] bg-background-tertiary px-3.5 py-3 text-sm leading-5 text-text-primary">
            <CalendarDays aria-hidden="true" className="mt-px h-4 w-4 flex-none" />
            <span>{skipSentence}</span>
          </div>
        ) : null}
        {unplaced.length > 0 && <p role="alert" className="m-0 mt-2 text-sm font-medium text-state-danger-fg">{k('pastTerm', { term: term?.name ?? '' })}</p>}
      </PlanStep>

      <div id="plan-papers">
        <PlanStep
          id="plan-step-papers"
          n={4}
          title={k('steps.papers')}
          done={added && papers.length > 0}
          compact={phone}
          answer={added ? k('answer.papers', { count: papers.length, value: formatNumber(papers.length) }) : undefined}
        >
          {!added ? (
            !type || !term ? (
              <p className="m-0 text-sm text-text-secondary">{k('chooseExam')}</p>
            ) : papers.length > 0 ? (
              <Button type="button" className="min-h-11 rounded-full px-5" onClick={() => setAdded(true)}>
                {k('add', { count: papers.length, value: formatNumber(papers.length) })}
              </Button>
            ) : (
              <p className="m-0 text-sm text-text-secondary">{k('noPaperCourses')}</p>
            )
          ) : (
            <PaperDays
              hint={k('move.hint')}
              dayLabel={(s) => k('move.day', { subject: s })}
              options={open.map((d) => ({ date: d, label: `${weekday(d, 'short')} ${monthDay(d)}` }))}
              onMove={(s, d) => setMoves((m) => ({ ...m, [s]: d }))}
              days={daysWithPapers.map((d) => ({
                date: d,
                label: `${weekday(d, 'long')} · ${monthDay(d)}`,
                subjects: subjects
                  .filter((s) => dayOf[s] === d)
                  .map((s) => {
                    const sat = papers.filter((p) => p.subject === s)
                    const gs = [...new Set(sat.flatMap((p) => p.grades))]
                    return { subject: s, label: subjectLabel(s), line: k('move.grades', { grades: gl(gs), count: sat.length, value: formatNumber(sat.length) }) }
                  }),
              }))}
            />
          )}
        </PlanStep>
      </div>
      {blocked && tried && reason && <p id={reasonId} role="status" className="m-0 text-sm text-state-warning-fg">{reason}</p>}
    </div>
  )

  const summary = [k('gradesCount', { count: chosen.length, value: formatNumber(chosen.length) }), range].filter(Boolean).join(' · ')

  return (
    <div data-page="exam-plan" className={cn('mx-auto w-full', wide ? 'max-w-[var(--content-max)] px-8 py-6' : phone ? 'px-4 pt-2' : 'px-6 pt-2')}>
      <h1 className={shellBar ? 'sr-only' : 'm-0 text-3xl font-bold tracking-tight text-text-primary'}>{k('title')}</h1>
      {sub && <p className={cn('m-0 text-text-secondary', shellBar ? 'mb-4 mt-2 text-[0.8125rem]' : 'mb-6 mt-1 text-[0.9375rem]')}>{sub}</p>}
      {wide ? (
        <div className="grid grid-cols-[7fr_5fr] items-start gap-8">
          <div className="flex flex-col gap-3">
            {form}
            <div className="mt-1 flex items-center justify-end gap-3">
              <Button type="button" variant="ghost" className="min-h-11 text-tint-ink" disabled={saving || rules.saveBlocked} onClick={() => void save(false)}>
                {k('keepDraft')}
              </Button>
              {ctx.perms.transition && (
                <Button type="button" className="min-h-11 rounded-[var(--radius-md)] px-4" isLoading={saving} disabled={saving} aria-describedby={blocked ? reasonId : undefined} onClick={primary}>
                  <CalendarCheck aria-hidden="true" className="h-4 w-4" />
                  {primaryLabel}
                </Button>
              )}
            </div>
          </div>
          <div className="sticky top-[4.5rem]">{routine}</div>
        </div>
      ) : (
        <>
          {form}
          {phone ? (
            routine && <div className="mt-6">{routine}</div>
          ) : (
            routine && (
              <>
                <button type="button" onClick={() => setPreview(true)} className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-full bg-background-secondary px-4 text-sm font-medium text-text-primary shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]">
                  <Eye aria-hidden="true" className="h-4 w-4" />
                  {k('routine.preview')}
                </button>
                <Sheet open={preview} onClose={() => setPreview(false)} title={k('routine.heading')} closeLabel={k('routine.close')}>
                  {routine}
                </Sheet>
              </>
            )
          )}
          <StickySaveBar summary={summary} primary={{ label: primaryLabel, onPress: primary, busy: saving, busyLabel: k('saving'), describedBy: blocked ? reasonId : undefined }} />
        </>
      )}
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
            leaving.current = true
            setAskDiscard(false)
            setTimeout(back, 0)
          }
        }}
        onCancel={() => {
          if (blocker.status === 'blocked') blocker.reset()
          setAskDiscard(false)
        }}
      />
    </div>
  )
}

function ChoiceRow({ label, value, options, onChange }: { label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (v: string) => void }): ReactNode {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <span className="text-sm font-medium text-text-primary">{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className={cn('inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium', o.value === value ? 'bg-tint-soft text-tint-ink' : 'bg-background-tertiary text-text-primary')}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
