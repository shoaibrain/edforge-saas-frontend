/**
 * Plan an exam (design `academics-exams-new`): choose the classes and the first
 * day, and the papers follow from their courses. The preview is the schedule as
 * families will read it.
 *
 * Not built, each waiting on the server: how papers are sat (own room or halls),
 * rooms and seats, and asking teachers to set their papers by a date.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, DateInput, ErrorState, Input, Segmented, SkeletonRows } from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import type { ExamResponseDto } from '@aibrains/shared-types'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useSchoolCalendarRange } from '../../../hooks/useDayStatus'
import { examKeys } from '../../../hooks/useExams'
import { defaultTerm, termById } from '../../../lib/exams/dates'
import { archetypePassPct, gradeListLabel } from '../../../lib/exams/grades'
import { suggestExamName } from '../../../lib/exams/name'
import { paperTotals, sittingOf, type PaperDraft } from '../../../lib/exams/papers'
import { mapLimit } from '../../../lib/exams/paging'
import { planOneExam } from '../../../lib/exams/plan-one'
import { useAcademicsI18n } from '../../../lib/i18n'
import { createExam, createExamCourse, parseApiError, transitionExamStatus } from '../../../services/academics.service'

const TYPES = ['terminal', 'unit_test', 'final'] as const
const addDays = (day: string, n: number) => (day ? new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10) : '')
const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())

export function PlanExam({ ctx, yearExams }: { ctx: ExamsContext; yearExams: readonly ExamResponseDto[] }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examPlan.${key}`, o)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const coursesQuery = useAllSchoolCourses(ctx.schoolId, {}, !!ctx.schoolId)

  const [termId, setTermId] = useState(() => defaultTerm(ctx.terms, ctx.today)?.id ?? '')
  const [type, setType] = useState<(typeof TYPES)[number]>('terminal')
  const [typedName, setName] = useState<string | null>(null)
  const [grades, setGrades] = useState<string[]>([])
  const [startDate, setStart] = useState('')
  const [shifts, setShifts] = useState<'one' | 'two'>('one')
  const [first, setFirst] = useState({ startTime: '10:00', endTime: '12:30' })
  const [second, setSecond] = useState({ startTime: '13:00', endTime: '15:30' })
  const [saving, setSaving] = useState(false)

  const term = termById(ctx.terms, termId)
  const chosen = ctx.gradeOrder.filter((g) => grades.includes(g))
  const span = chosen.length ? gradeListLabel(chosen, ctx.gradeOrder, ctx.gradeLabel) : ''
  const suggested = term ? suggestExamName({ type, term, yearLabel: ctx.yearLabel, existing: yearExams.map((e) => e.examName), words: { ordinals: ['1', '2', '3', '4'], typeLabel: k(`types.${type}`) }, gradeSuffix: span, isWholeSchool: chosen.length === ctx.gradeOrder.length }) : k(`types.${type}`)
  const name = typedName ?? suggested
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
  const shownGrades = chosen.slice(-3)
  const time = (label: string, value: typeof first, set: (v: typeof first) => void) => (
    <fieldset className="m-0 flex flex-wrap items-end gap-3 border-0 p-0">
      <legend className="mb-1 text-phone-footnote font-semibold">{label}</legend>
      <Input type="time" aria-label={`${label}: ${k('from')}`} value={value.startTime} onChange={(e) => set({ ...value, startTime: e.target.value })} />
      <Input type="time" aria-label={`${label}: ${k('to')}`} value={value.endTime} onChange={(e) => set({ ...value, endTime: e.target.value })} />
    </fieldset>
  )
  const card = 'rounded-2xl bg-background-secondary p-5'

  return (
    <div className="mx-auto w-full max-w-6xl p-4 md:p-8">
      <Button variant="plain" onClick={() => void navigate({ to: '/exams' })}>{k('back')}</Button>
      <h1 className="large-title mb-1 mt-2 text-text-primary">{k('title')}</h1>
      {term ? <p className="mt-0 text-phone-subhead text-text-secondary">{k('termEnds', { term: term.name, date: day(term.endDate) })}</p> : null}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <section className={card} aria-label={k('exam')}>
            <h2 className="mt-0 text-phone-headline font-semibold">{k('exam')}</h2>
            {ctx.terms.length > 1 ? <Segmented aria-label={k('term')} value={termId} onChange={setTermId} options={ctx.terms.map((x) => ({ value: x.id, label: x.name }))} /> : null}
            <div className="my-3">
              <Segmented aria-label={k('kind')} value={type} onChange={setType} options={TYPES.map((value) => ({ value, label: k(`types.${value}`) }))} />
            </div>
            <Input aria-label={k('name')} value={name} onChange={(e) => setName(e.target.value)} />
          </section>
          <section className={card} aria-label={k('classes')}>
            <h2 className="mt-0 text-phone-headline font-semibold">{k('classes')}</h2>
            <div className="flex flex-wrap gap-2">
              {ctx.gradeOrder.map((g) => (
                <Button key={g} variant={grades.includes(g) ? 'gray' : 'plain'} aria-pressed={grades.includes(g)} onClick={() => setGrades((now) => (now.includes(g) ? now.filter((x) => x !== g) : [...now, g]))}>
                  {ctx.gradeLabel(g)}
                </Button>
              ))}
            </div>
          </section>
          <section className={card} aria-label={k('dates')}>
            <h2 className="mt-0 text-phone-headline font-semibold">{k('dates')}</h2>
            <label className="mb-3 block text-phone-footnote font-semibold" htmlFor="plan-start">{k('firstDay')}</label>
            <DateInput id="plan-start" calendarSystem={ctx.calendar} value={startDate} max={term?.endDate} today={startDate || term?.startDate || ctx.today} onChange={setStart} />
            <div className="my-3">
              <Segmented aria-label={k('shifts')} value={shifts} onChange={setShifts} options={[{ value: 'one', label: k('oneShift') }, { value: 'two', label: k('twoShifts') }]} />
            </div>
            {time(shifts === 'two' ? k('firstShift') : k('times'), first, setFirst)}
            {shifts === 'two' ? <div className="mt-3">{time(k('secondShift'), second, setSecond)}</div> : null}
            {badTimes ? <p role="alert" className="text-phone-footnote text-state-danger-fg">{k('badTimes')}</p> : null}
            {outside ? <p role="alert" className="text-phone-footnote text-state-danger-fg">{k('outside')}</p> : null}
            {calendar.isError ? <p role="alert" className="text-phone-footnote text-state-warning-fg">{k('noCalendar')}</p> : null}
          </section>
          <section className={card} aria-label={k('papers')}>
            <h2 className="mt-0 text-phone-headline font-semibold">{k('papers')}</h2>
            {coursesQuery.isError ? (
              <ErrorState title={k('coursesError')} size="card" onRetry={coursesQuery.retry} />
            ) : coursesQuery.isLoading ? (
              <div role="status" aria-label={k('loading')}><SkeletonRows rows={2} /></div>
            ) : (
              <p className="m-0 text-phone-footnote text-text-secondary">{chosen.length ? k('papersFrom', { count: plan.papers.length, value: formatNumber(plan.papers.length) }) : k('chooseClasses')}</p>
            )}
          </section>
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
        </aside>
      </div>
    </div>
  )
}
