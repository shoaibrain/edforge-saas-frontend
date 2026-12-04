/**
 * T3 Academics on a phone (/academics, #717 plan §4 B5, spec §11.16): the
 * school-year strip, the phase's card first, "Also this time of year" for the
 * next two, what needs attention, and the sections. The person can arrange
 * the cards (T3b, `?arrange=1`).
 *
 * Reads, and each card shows only what its read returns: the current year,
 * terms and the year's exams; the overview summary (enrolled, classrooms,
 * today's attendance by grade); attendance alerts; the year's classrooms (no
 * teacher); waiting students; and, while an exam is in its window, that one
 * exam's papers and saved marks. No staff reads.
 */
import { useContext, useMemo, useState } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { ABACContext, usePermission } from '@edforge/abac'
import { AvatarStack, EmptyState, GroupedList, ListRow, Meter, MobilePageFrame, Button } from '@edforge/ui'
import { useExamsContext } from '../../../hooks/useExamsContext'
import { useYearExams } from '../../../hooks/useExams'
import { useExamDetail } from '../../../hooks/useExamDetail'
import { useAcademicsOverview, useCombinedAlerts } from '../../../hooks/useAcademicsOverview'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useStudentTotal } from '../../../hooks/useStudents'
import { useSchoolProfile } from '../../../hooks/useSchool'
import { useAttendanceSummary } from '../../../hooks/useAttendance'
import { termContaining, daysFrom } from '../../../lib/exams/dates'
import { weekOfTerm } from '../../../lib/overview/todo'
import { arrangeCards, examsInWindow, nextExam, phaseOf, prefsKey, readPrefs, type ArrangePrefs, type OverviewCard } from '../../../lib/overview/phase'
import { monthsOfYear } from '../../../lib/school/calendar'
import { useAcademicsI18n } from '../../../lib/i18n'
import { YearMonths } from './YearMonths'
import { ArrangeAcademics } from './ArrangeAcademics'

const WARN = 'text-[rgb(var(--state-warning-fg))]'
const LOW_ATTENDANCE = 80

export function PhoneOverview({ arranging }: { arranging: boolean }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const router = useRouter()
  const ctx = useExamsContext()
  const userId = useContext(ABACContext)?.user?.id
  const k = (key: string, o?: Record<string, unknown>) => t(`moduleOverview.phone.${key}`, o)
  const link = (to: Record<string, unknown>) => ({ href: router.buildLocation(to as never).publicHref, onPress: () => void navigate(to as never) })

  const school = useSchoolProfile(ctx.schoolId || null)
  const overview = useAcademicsOverview(ctx.schoolId || null, ctx.academicYearId || undefined)
  const canAttendance = usePermission('view', 'attendance', ctx.schoolId || undefined)
  // The day's summary carries each grade's present rate; the dashboard read drops it.
  const todaySummary = useAttendanceSummary({ schoolId: ctx.schoolId, date: ctx.today, academicYearId: ctx.academicYearId || undefined, enabled: canAttendance && !!ctx.academicYearId })
  const alerts = useCombinedAlerts(ctx.schoolId || null, ctx.academicYearId || undefined, !overview.isLoading)
  const year = useYearExams(ctx.schoolId, ctx.academicYearId, ctx.perms.view && !!ctx.academicYearId)
  const exams = useMemo(() => year.data?.items ?? [], [year.data])
  const sections = useAllSchoolSections(ctx.schoolId, ctx.academicYearId || undefined)
  const waiting = useStudentTotal(ctx.schoolId, { status: 'pending' })
  const current = examsInWindow(exams, ctx.today)[0]
  const marks = useExamDetail(current, ctx.schoolId, ctx.perms.view && !!current)

  const storeKey = prefsKey(userId, ctx.schoolId)
  const [prefs, setPrefs] = useState<ArrangePrefs>(() => readPrefs(typeof localStorage === 'undefined' ? null : localStorage.getItem(storeKey)))
  const savePrefs = (p: ArrangePrefs) => {
    setPrefs(p)
    try {
      localStorage.setItem(storeKey, JSON.stringify(p))
    } catch {
      /* a full or blocked store keeps the layout for this visit only */
    }
  }

  if (!ctx.yearLoading && !ctx.year) {
    return (
      <MobilePageFrame title={k('title')} chrome="root">
        <EmptyState size="card" title={k('noYear')} />
      </MobilePageFrame>
    )
  }

  const y = ctx.year
  const phase = y ? phaseOf({ today: ctx.today, yearStart: y.startDate, yearEnd: y.endDate, exams }) : 'teaching'
  const cards = arrangeCards(phase, prefs)
  const months = y ? monthsOfYear(y.startDate, y.endDate, ctx.calendar) : []
  const term = termContaining(ctx.terms, ctx.today)
  const termWeeks = term ? Math.max(1, Math.ceil((daysFrom(term.startDate, term.endDate) + 1) / 7)) : null
  const phaseLine = term && termWeeks ? k('termWeek', { term: term.name, week: formatNumber(Math.min(weekOfTerm(term, ctx.today), termWeeks)), weeks: formatNumber(termWeeks) }) : k(`phase.${phase}`)
  const next = nextExam(exams, ctx.today)
  const milestone = next ? k('inDays', { count: next.days, name: next.exam.examName, value: formatNumber(next.days) }) : undefined

  if (arranging) {
    return <ArrangeAcademics phase={phase} prefs={prefs} months={months} bs={ctx.bs} language={i18n.language} onDone={(p) => { savePrefs(p); void navigate({ search: {} as never, replace: true }) }} onCancel={() => void navigate({ search: {} as never, replace: true })} />
  }

  const summary = todaySummary.data ?? overview.todayAttendanceSummary
  const byGrade = summary?.byGradeLevel ?? {}
  const gradeCodes = ctx.gradeOrder.filter((g) => (overview.enrollmentByGradeLevel?.[g] ?? 0) > 0 || byGrade[g])
  const marked = gradeCodes.filter((g) => byGrade[g] && byGrade[g].total > 0)
  const lowest = marked.reduce<string | null>((low, g) => (low === null || byGrade[g].rate < byGrade[low].rate ? g : low), null)
  const attendanceSentence = lowest ? k('attendance.lowest', { grade: ctx.gradeLabel(lowest), rate: formatNumber(Math.round(byGrade[lowest].rate)) }) : k('attendance.none')

  const papersIn = marks.progress.filter((p) => p.expected !== null && p.expected > 0 && p.marked >= p.expected).length
  const daysLeft = current ? daysFrom(ctx.today, current.endDate) : null
  const marksLine = current ? [k('marks.papers', { count: marks.papers.length, done: formatNumber(papersIn), total: formatNumber(marks.papers.length) }), daysLeft !== null ? (daysLeft > 0 ? k('marks.daysLeft', { count: daysLeft, value: formatNumber(daysLeft) }) : daysLeft === 0 ? k('marks.today') : k('marks.ended')) : ''].filter(Boolean).join(' · ') : ''

  const noTeacher = sections.sections.filter((s) => !s.primaryTeacherId && (s.staff ?? []).length === 0)
  const atRisk = alerts.students.filter((s) => s.attendanceRate < LOW_ATTENDANCE)
  const final = exams.find((e) => e.examType === 'final') as ExamResponseDto | undefined

  const lead = (card: OverviewCard) => {
    switch (card) {
      case 'attendance':
        return (
          <GroupedList key={card} header={k('attendance.title')}>
            <ListRow title={<span className="font-semibold">{attendanceSentence}</span>} accessory="none" />
            {gradeCodes.length === 0 ? (
              <ListRow title={k('attendance.noGrades')} accessory="none" />
            ) : (
              gradeCodes.map((g) => {
                const r = byGrade[g]
                const on = !!r && r.total > 0
                return (
                  <li key={g} className="grid grid-cols-[6.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 px-4 py-2 text-base">
                    <span className={g === lowest ? 'font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]'}>{ctx.gradeLabel(g)}</span>
                    <Meter value={on ? r.rate : 0} max={100} tone="academics" label={on ? k('attendance.meter', { grade: ctx.gradeLabel(g), rate: Math.round(r.rate) }) : k('attendance.notYetFor', { grade: ctx.gradeLabel(g) })} />
                    <b className={on ? 'text-end tabular-nums text-[rgb(var(--text-primary))]' : 'text-end text-sm font-normal text-[rgb(var(--text-secondary))]'}>{on ? `${formatNumber(Math.round(r.rate))}%` : k('attendance.notYet')}</b>
                  </li>
                )
              })
            )}
            <ListRow title={k('attendance.open')} {...link({ to: '/classrooms', search: { tab: 'attendance' } })} />
          </GroupedList>
        )
      case 'marks':
        return (
          <GroupedList key={card} header={k('marks.title')}>
            {current ? (
              <>
                <ListRow
                  title={<span className="font-semibold">{marks.pct !== null ? k('marks.entered', { name: current.examName, pct: formatNumber(marks.pct) }) : current.examName}</span>}
                  subtitle={marksLine}
                  {...link({ to: '/exams/$examId', params: { examId: current.examId }, search: {} })}
                />
                {marks.pct !== null && (
                  <li className="px-4 pb-3 pt-1">
                    <Meter value={marks.pct} max={100} tone="academics" label={k('marks.meter', { name: current.examName, pct: marks.pct })} />
                  </li>
                )}
                {examsInWindow(exams, ctx.today).slice(1, 3).map((e) => (
                  <ListRow key={e.examId} title={e.examName} value={t(`examModule.status.${e.status}`)} {...link({ to: '/exams/$examId', params: { examId: e.examId }, search: {} })} />
                ))}
              </>
            ) : (
              <ListRow title={k('marks.none')} subtitle={milestone} {...link({ to: '/exams', search: {} })} />
            )}
          </GroupedList>
        )
      case 'admissions':
        return (
          <GroupedList key={card} header={k('admissions.title')}>
            <ListRow title={k('admissions.waiting')} value={waiting.data != null ? formatNumber(waiting.data) : undefined} {...link({ to: '/students', search: { tab: 'enrollments' } })} />
            <ListRow title={k('admissions.noTeacher')} value={sections.isLoading ? undefined : formatNumber(noTeacher.length)} {...link({ to: '/classrooms', search: {} })} />
            <ListRow title={k('admissions.enrolled')} value={overview.totalEnrolled !== null ? formatNumber(overview.totalEnrolled) : undefined} {...link({ to: '/students', search: {} })} />
          </GroupedList>
        )
      case 'closing': {
        const steps = [
          { key: 'marks', done: !!final && (final.status === 'closed' || final.status === 'published') },
          { key: 'publish', done: final?.status === 'published' },
          { key: 'promote', done: false },
        ]
        return (
          <GroupedList key={card} header={k('closing.title')} footer={final ? undefined : k('closing.noFinal')}>
            {steps.map((s, i) => (
              <ListRow
                key={s.key}
                leading={
                  <span aria-hidden="true" className={s.done ? 'grid h-7 w-7 place-items-center rounded-full bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]' : 'grid h-7 w-7 place-items-center rounded-full bg-[rgb(var(--track))] text-sm font-semibold text-[rgb(var(--text-secondary))]'}>
                    {s.done ? <Check className="h-4 w-4" /> : formatNumber(i + 1)}
                  </span>
                }
                title={k(`closing.${s.key}`)}
                subtitle={s.done ? k('closing.done') : s.key === 'promote' ? k('closing.promoteWhere') : undefined}
                {...(final && s.key !== 'promote' ? link({ to: '/exams/$examId', params: { examId: final.examId }, search: {} }) : { accessory: 'none' as const })}
              />
            ))}
          </GroupedList>
        )
      }
    }
  }

  const row = (card: OverviewCard) => {
    switch (card) {
      case 'attendance':
        return <ListRow key={card} title={summary && summary.totalStudents > 0 ? ((summary.totalRecorded ?? summary.present + summary.absent + summary.late + summary.excused) > 0 ? k('also.attendance', { rate: formatNumber(Math.round(summary.attendanceRate)) }) : k('also.attendanceNotTaken')) : k('attendance.title')} subtitle={lowest ? attendanceSentence : undefined} {...link({ to: '/classrooms', search: { tab: 'attendance' } })} />
      case 'marks':
        return current ? (
          <ListRow key={card} title={marks.pct !== null ? k('marks.entered', { name: current.examName, pct: formatNumber(marks.pct) }) : current.examName} subtitle={marksLine} {...link({ to: '/exams/$examId', params: { examId: current.examId }, search: {} })} />
        ) : (
          <ListRow key={card} title={k('also.exams')} subtitle={milestone} {...link({ to: '/exams', search: {} })} />
        )
      case 'admissions':
        return <ListRow key={card} title={k('admissions.title')} subtitle={waiting.data ? k('also.waiting', { count: waiting.data, value: formatNumber(waiting.data) }) : undefined} {...link({ to: '/students', search: { tab: 'enrollments' } })} />
      case 'closing':
        return <ListRow key={card} title={k('closing.title')} subtitle={final ? t(`examModule.status.${final.status}`) : k('closing.noFinal')} {...link({ to: '/exams', search: {} })} />
    }
  }

  const [first, ...rest] = cards
  const also = rest.slice(0, 2)
  const state = ctx.yearLoading || overview.isLoading ? 'loading' : 'ready'

  return (
    <MobilePageFrame
      title={k('title')}
      chrome="root"
      caption={[school.data?.name, ctx.yearLabel].filter(Boolean).join(' · ') || undefined}
      state={state}
      trailing={
        <Button variant="ghost" onClick={() => void navigate({ search: { arrange: true } as never })}>
          {k('edit')}
        </Button>
      }
    >
      {months.length > 0 && <YearMonths months={months} today={ctx.today} bs={ctx.bs} language={i18n.language} phaseLine={phaseLine} milestone={milestone} label={k('yearLabel')} />}

      {first && lead(first)}

      {also.length > 0 && (
        <GroupedList header={k('also.title')} footer={prefs.follow ? k('also.footer') : undefined}>
          {also.map(row)}
        </GroupedList>
      )}

      {(atRisk.length > 0 || noTeacher.length > 0) && (
        <GroupedList header={k('needs.title')}>
          {atRisk.length > 0 && (
            <ListRow
              leading={<AvatarStack people={atRisk.map((s) => ({ name: s.studentName }))} max={2} label={k('needs.atRiskLabel', { count: atRisk.length, value: formatNumber(atRisk.length) })} />}
              title={k('needs.atRisk', { count: atRisk.length, value: formatNumber(atRisk.length), pct: formatNumber(LOW_ATTENDANCE) })}
              {...link({ to: '/students', search: {} })}
            />
          )}
          {noTeacher.length > 0 && <ListRow title={<span className={WARN}>{k('needs.noTeacher', { count: noTeacher.length, value: formatNumber(noTeacher.length) })}</span>} {...link({ to: '/classrooms', search: {} })} />}
        </GroupedList>
      )}

      <GroupedList aria-label={k('sections')}>
        <ListRow title={k('students')} value={overview.totalEnrolled !== null ? formatNumber(overview.totalEnrolled) : undefined} {...link({ to: '/students', search: {} })} />
        <ListRow title={k('classrooms')} value={overview.activeSections !== null ? formatNumber(overview.activeSections) : undefined} {...link({ to: '/classrooms', search: {} })} />
        {ctx.perms.view && <ListRow title={k('exams')} value={year.data ? formatNumber(exams.length) : undefined} {...link({ to: '/exams', search: {} })} />}
      </GroupedList>
    </MobilePageFrame>
  )
}
