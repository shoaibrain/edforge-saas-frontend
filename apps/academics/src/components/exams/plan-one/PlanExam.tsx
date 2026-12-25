/**
 * Plan an exam (design `academics-exams-new`): choose the classes and the first
 * day, and the papers follow from their courses. The preview is the schedule as
 * families will read it.
 *
 * Not built, each waiting on the server: how papers are sat (own room or halls),
 * rooms and seats, and asking teachers to set their papers by a date.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CalendarDays, Check } from 'lucide-react'
import { Button, DateInput, ErrorState, Input, OptionCardGroup, Segmented, SkeletonRows, useIsPhone } from '@edforge/ui'
import { formatSchoolDate, formatSchoolTime } from '@edforge/date-utils'
import type { ExamResponseDto } from '@aibrains/shared-types'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useSchoolCalendarRange } from '../../../hooks/useDayStatus'
import { examKeys } from '../../../hooks/useExams'
import { defaultTerm, termById } from '../../../lib/exams/dates'
import { archetypePassPct, gradeListLabel } from '../../../lib/exams/grades'
import { suggestExamName } from '../../../lib/exams/name'
import { eligibleCourses, paperTotals, sittingOf, type PaperDraft } from '../../../lib/exams/papers'
import { publishTrail } from '../../../lib/classroom-title'
import { mapLimit } from '../../../lib/exams/paging'
import { planOneExam } from '../../../lib/exams/plan-one'
import { useAcademicsI18n } from '../../../lib/i18n'
import { createExam, createExamCourse, parseApiError, transitionExamStatus } from '../../../services/academics.service'

const TYPES = ['terminal', 'unit_test', 'final'] as const
const addDays = (day: string, n: number) => (day ? new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10) : '')
const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())

/** A step of the plan: its number while it waits, a check once answered, the answer beside its name. */
function Step({ n, title, done, answer, children }: { n: number; title: string; done: boolean; answer?: ReactNode; children?: ReactNode }) {
  return (
    <section className="rounded-2xl bg-background-secondary p-5" aria-label={title}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[rgb(var(--text-primary))] text-phone-footnote font-semibold text-[rgb(var(--background-primary))]">
          {done ? <Check className="h-4 w-4" /> : n}
        </span>
        <h2 className="m-0 flex-1 text-phone-body font-semibold">{title}</h2>
        {answer ? <div className="flex items-center gap-1 text-right text-phone-footnote text-text-secondary">{answer}</div> : null}
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
    </section>
  )
}

export function PlanExam({ ctx, yearExams }: { ctx: ExamsContext; yearExams: readonly ExamResponseDto[] }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examPlan.${key}`, o)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const coursesQuery = useAllSchoolCourses(ctx.schoolId, {}, !!ctx.schoolId)

  const [termId, setTermId] = useState(() => defaultTerm(ctx.terms, ctx.today)?.id ?? '')
  const [type, setType] = useState<(typeof TYPES)[number]>('terminal')
  const [typedName, setName] = useState<string | null>(null)
  const [picked, setGrades] = useState<string[] | null>(null)
  const [typedStart, setStart] = useState<string | null>(null)
  const [shifts, setShifts] = useState<'one' | 'two'>('one')
  const [shiftsPicked, setShiftsPicked] = useState(false)
  const [editingExam, setEditingExam] = useState(false)
  const phone = useIsPhone()
  const title = k('title')
  const examsLabel = k('back')
  useEffect(() => publishTrail('/exams/new', [{ label: examsLabel, path: '/academics/exams' }, { label: title }]), [examsLabel, title])
  const [first, setFirst] = useState({ startTime: '10:00', endTime: '12:30' })
  const [second, setSecond] = useState({ startTime: '13:00', endTime: '15:30' })
  const [saving, setSaving] = useState(false)

  const term = termById(ctx.terms, termId)
  // Every grade with courses to set papers from is in until it is taken out.
  const withCourses = ctx.gradeOrder.filter((g) => eligibleCourses(coursesQuery.courses, [g], []).some((e) => e.fit !== 'none'))
  const grades = picked ?? withCourses
  const startDate = typedStart ?? term?.examStartDate ?? ''
  const chosen = ctx.gradeOrder.filter((g) => grades.includes(g))
  const without = coursesQuery.isLoading || coursesQuery.isError ? [] : ctx.gradeOrder.filter((g) => !withCourses.includes(g))
  const span = chosen.length ? gradeListLabel(chosen, ctx.gradeOrder, ctx.gradeLabel) : ''
  const suggested = term ? suggestExamName({ type, term, yearLabel: ctx.yearLabel, existing: yearExams.map((e) => e.examName), words: { ordinals: ['1', '2', '3', '4'], typeLabel: k(`types.${type}`) }, gradeSuffix: span, isWholeSchool: chosen.join() === withCourses.join() }) : k(`types.${type}`)
  // A term exam is named for its term ("Winter term exams") unless one by that name exists.
  const termExams = term && type === 'terminal' ? k('termName', { term: term.name }) : ''
  const name = typedName ?? (termExams && !yearExams.some((e) => e.examName === termExams) && chosen.join() === withCourses.join() ? termExams : suggested)
  // With two shifts, the upper half of the grades sits first and the rest after lunch.
  const upper = new Set(chosen.slice(Math.floor(chosen.length / 2)))

  const calendar = useSchoolCalendarRange(ctx.schoolId, startDate, addDays(startDate, 60), !!ctx.schoolId && !!startDate)
  const plan = planOneExam({
    courses: coursesQuery.courses,
    grades: chosen,
    startDate,
    passPct: archetypePassPct(ctx.archetype),
    closed: (day) => {
      const known = calendar.data?.get(day)
      return known ? known.isInstructionalDay === false : isWeekend(day)
    },
    sitting: (g) => (shifts === 'two' && !g.some((x) => upper.has(x)) ? second : first),
  })

  const badTimes = first.endTime <= first.startTime || (shifts === 'two' && second.endTime <= second.startTime)
  const outside = !!term && !!plan.startDate && (plan.startDate < term.startDate || plan.endDate > term.endDate)
  const ready = !!term && !!name.trim() && plan.papers.length > 0 && !!plan.startDate && !badTimes && !outside && !calendar.isLoading

  const save = async (schedule: boolean) => {
    setSaving(true)
    try {
      const created = await createExam({
        examName: name.trim(),
        schoolId: ctx.schoolId,
        academicYearId: ctx.academicYearId,
        termId,
        examType: type as ExamResponseDto['examType'],
        gradeLevels: chosen,
        startDate: plan.startDate,
        endDate: plan.endDate,
      })
      let failed = 0
      await mapLimit(plan.papers, 3, async (p: PaperDraft) => {
        const totals = paperTotals(p)
        try {
          await createExamCourse(created.examId, {
            schoolId: ctx.schoolId,
            courseId: p.courseId,
            maxMarks: totals.maxMarks,
            passingMarks: totals.passingMarks,
            ...(p.creditHours !== undefined && { creditHours: p.creditHours }),
            ...(sittingOf(p) as object),
          })
        } catch {
          failed++
        }
      })
      void queryClient.invalidateQueries({ queryKey: examKeys.all })
      if (failed) {
        // The exam is saved: finishing it happens on its own edit page, never by creating it twice.
        toast.error(k('partial', { count: failed }))
        void navigate({ to: '/exams/$examId/edit', params: { examId: created.examId } })
        return
      }
      if (schedule) {
        try {
          await transitionExamStatus(created.examId, ctx.schoolId, 'scheduled')
          toast.success(k('scheduled'))
        } catch (error) {
          toast.error(`${k('keptDraft')} ${parseApiError(error).message}`)
        }
      } else toast.success(k('saved'))
      void navigate({ to: '/exams/$examId', params: { examId: created.examId } })
    } catch (error) {
      toast.error(parseApiError(error).message)
    } finally {
      setSaving(false)
    }
  }

  const day = (d: string) => (d ? formatSchoolDate(d, 'monthDay', { calendar: ctx.calendar, language: ctx.lang }) : '')
  const clock = (time: string) => formatSchoolTime(`2000-01-01T${time}:00Z`, { timeZone: 'UTC', language: ctx.lang })
  const closedDays = [...(calendar.data?.values() ?? [])]
    .map((d) => ({ date: d.date.slice(0, 10), name: d.name ?? d.reason, open: d.isInstructionalDay }))
    .filter((d) => !d.open && !isWeekend(d.date) && d.date >= plan.startDate && d.date <= plan.endDate)
    .map((d) => {
      const on = formatSchoolDate(d.date, 'weekday', { calendar: ctx.calendar, language: ctx.lang })
      return d.name ? `${on} (${d.name})` : on
    })
  const shownGrades = chosen.slice(-3)
  const sittings = chosen.length
    ? [
        { label: shifts === 'two' ? k('firstShift') : k('times'), at: first, grades: shifts === 'two' ? chosen.filter((g) => upper.has(g)) : chosen },
        ...(shifts === 'two' ? [{ label: k('secondShift'), at: second, grades: chosen.filter((g) => !upper.has(g)) }] : []),
      ].filter((x) => x.grades.length)
    : []
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
  const dayFrom = Math.min(...sittings.map((x) => minutes(x.at.startTime)))
  const dayTo = Math.max(...sittings.map((x) => minutes(x.at.endTime)))
  const time = (label: string, value: typeof first, set: (v: typeof first) => void) => (
    <fieldset className="m-0 flex flex-wrap items-end gap-3 border-0 p-0">
      <legend className="mb-1 text-phone-footnote font-semibold">{label}</legend>
      <Input type="time" aria-label={`${label}: ${k('from')}`} value={value.startTime} onChange={(e) => set({ ...value, startTime: e.target.value })} />
      <Input type="time" aria-label={`${label}: ${k('to')}`} value={value.endTime} onChange={(e) => set({ ...value, endTime: e.target.value })} />
    </fieldset>
  )
  const card = 'rounded-2xl bg-background-secondary p-5'
  const examOpen = editingExam || !term || !name.trim()
  const datesAnswer = plan.startDate && !badTimes ? k('datesAnswer', { from: day(plan.startDate), to: day(plan.endDate), times: sittings.map((x) => clock(x.at.startTime)).sort().join(' · ') }) : ''

  return (
    <div className="mx-auto w-full max-w-6xl p-4 md:p-8">
      {/* The phone's bar already names the page and carries Cancel. */}
      <h1 className={phone ? 'sr-only' : 'large-title mb-1 mt-2 text-text-primary'}>{title}</h1>
      {term ? <p className="mt-0 text-phone-subhead text-text-secondary">{k('termEnds', { term: term.name, date: day(term.endDate) })}</p> : null}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex flex-col gap-3">
          <Step
            n={1}
            title={k('exam')}
            done={!examOpen}
            answer={examOpen ? undefined : <><span>{name}</span><Button variant="plain" onClick={() => setEditingExam(true)}>{k('change')}</Button></>}
          >
            {examOpen ? (
              <>
                {ctx.terms.length > 1 ? <Segmented aria-label={k('term')} value={termId} onChange={setTermId} options={ctx.terms.map((x) => ({ value: x.id, label: x.name }))} /> : null}
                <div className="my-3">
                  <Segmented aria-label={k('kind')} value={type} onChange={setType} options={TYPES.map((value) => ({ value, label: k(`types.${value}`) }))} />
                </div>
                <label className="mb-1 block text-phone-footnote font-semibold" htmlFor="plan-name">{k('name')}</label>
                <Input id="plan-name" value={name} onChange={(e) => setName(e.target.value)} />
              </>
            ) : null}
          </Step>
          <Step n={2} title={k('how')} done={shiftsPicked}>
            <OptionCardGroup
              label={k('how')}
              value={shifts}
              onChange={(value) => { setShifts(value as 'one' | 'two'); setShiftsPicked(true) }}
              options={[
                { value: 'one', title: k('oneShift'), hint: k('oneShiftHint') },
                { value: 'two', title: k('twoShifts'), hint: k('twoShiftsHint') },
              ]}
            />
          </Step>
          <Step n={3} title={k('classes')} done={chosen.length > 0} answer={span}>
            <div className="flex flex-wrap gap-2">
              {ctx.gradeOrder.map((g) => {
                const on = grades.includes(g)
                return (
                  <Button key={g} variant="gray" className={on ? 'min-w-11 rounded-full bg-[rgb(var(--tint)/0.12)] text-[rgb(var(--tint-ink))]' : 'min-w-11 rounded-full'} aria-label={ctx.gradeLabel(g)} aria-pressed={on} onClick={() => setGrades(on ? grades.filter((x) => x !== g) : [...grades, g])}>
                    {on ? <Check aria-hidden="true" /> : null}
                    {/^\d+$/.test(g) ? g : ctx.gradeLabel(g)}
                  </Button>
                )
              })}
            </div>
            {without.length ? <p className="mb-0 mt-2.5 text-phone-footnote text-text-secondary">{k('noCourses', { grades: gradeListLabel(without, ctx.gradeOrder, ctx.gradeLabel) })}</p> : null}
          </Step>
          <Step n={4} title={k('dates')} done={!!datesAnswer && !outside} answer={datesAnswer}>
            <label className="mb-1 block text-phone-footnote font-semibold" htmlFor="plan-start">{k('firstDay')}</label>
            <DateInput id="plan-start" calendarSystem={ctx.calendar} value={startDate} max={term?.endDate} today={startDate || term?.startDate || ctx.today} onChange={setStart} />
            <div className="mt-3">{time(shifts === 'two' ? k('firstShift') : k('times'), first, setFirst)}</div>
            {shifts === 'two' ? <div className="mt-3">{time(k('secondShift'), second, setSecond)}</div> : null}
            {closedDays.length ? (
              <p className="mb-0 mt-3 flex gap-2 rounded-xl bg-background-tertiary p-3 text-phone-footnote">
                <CalendarDays aria-hidden="true" className="h-4 w-4 flex-none" />
                <span>{k('closedDays', { days: closedDays.join(', ') })}</span>
              </p>
            ) : null}
            {badTimes ? <p role="alert" className="text-phone-footnote text-state-danger-fg">{k('badTimes')}</p> : null}
            {outside ? <p role="alert" className="text-phone-footnote text-state-danger-fg">{k('outside')}</p> : null}
            {calendar.isError ? <p role="alert" className="text-phone-footnote text-state-warning-fg">{k('noCalendar')}</p> : null}
          </Step>
          <Step
            n={5}
            title={k('papers')}
            done={plan.papers.length > 0}
            answer={coursesQuery.isError || coursesQuery.isLoading ? undefined : chosen.length ? k('papersFrom', { count: plan.papers.length, value: formatNumber(plan.papers.length) }) : k('chooseClasses')}
          >
            {coursesQuery.isError ? (
              <ErrorState title={k('coursesError')} size="card" onRetry={coursesQuery.retry} />
            ) : coursesQuery.isLoading ? (
              <div role="status" aria-label={k('loading')}><SkeletonRows rows={2} /></div>
            ) : null}
          </Step>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="plain" disabled={!ready || saving} onClick={() => void save(false)}>{k('draft')}</Button>
            <Button variant="filled" disabled={!ready || saving} onClick={() => void save(true)}>{k('schedule', { count: plan.papers.length, value: formatNumber(plan.papers.length) })}</Button>
          </div>
        </div>
        <aside aria-label={k('preview')}>
          <h2 className="text-phone-subhead font-semibold text-text-secondary">{k('preview')}</h2>
          {plan.startDate && plan.papers.length ? (
            <div className={card}>
              <p className="mt-0 text-center text-phone-subhead font-semibold">{name}</p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-phone-footnote">
                  <thead>
                    <tr>
                      <th scope="col" className="py-2">{k('date')}</th>
                      {shownGrades.map((g) => <th key={g} scope="col" className="px-2 py-2">{ctx.gradeLabel(g)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {plan.days.map((d) => (
                      <tr key={d.subject} className="border-t border-border-secondary">
                        <th scope="row" className="whitespace-nowrap py-2 font-normal">{day(d.date)}</th>
                        {shownGrades.map((g) => <td key={g} className="px-2 py-2">{d.byGrade.get(g) ?? ''}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {chosen.length > shownGrades.length ? <p className="mb-0 text-phone-footnote text-text-secondary">{k('shown', { shown: shownGrades.length, all: chosen.length })}</p> : null}
            </div>
          ) : (
            <p className="text-phone-footnote text-text-secondary">{k('previewEmpty')}</p>
          )}
          {sittings.length && !badTimes ? (
            <>
              <h2 className="mt-7 text-phone-subhead font-semibold text-text-secondary">{k('dayRuns')}</h2>
              <ul className={`${card} m-0 flex list-none flex-col gap-4`}>
                {sittings.map((x) => {
                  const students = ctx.studentsByGrade ? x.grades.reduce((n, g) => n + (ctx.studentsByGrade?.[g] ?? 0), 0) : null
                  return (
                    <li key={x.label}>
                      <div aria-hidden="true" className="relative mb-1.5 h-6 rounded-md bg-background-tertiary">
                        <span className="absolute inset-y-0 rounded-md bg-[rgb(var(--text-primary))]" style={{ left: `${((minutes(x.at.startTime) - dayFrom) / (dayTo - dayFrom)) * 100}%`, width: `${((minutes(x.at.endTime) - minutes(x.at.startTime)) / (dayTo - dayFrom)) * 100}%` }} />
                      </div>
                      <p className="m-0 text-phone-footnote">
                        <strong>{gradeListLabel(x.grades, ctx.gradeOrder, ctx.gradeLabel)}</strong> · {k('timeRange', { from: clock(x.at.startTime), to: clock(x.at.endTime) })}
                      </p>
                      {students ? <p className="m-0 text-phone-footnote text-text-secondary">{k('students', { count: students, value: formatNumber(students) })}</p> : null}
                    </li>
                  )
                })}
              </ul>
            </>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
