/**
 * Academics Overview, wave 4 (plan §5.5, Overview.dc.html), on larger
 * screens. Route trace: shell academicsRoute → academics indexRoute (/) →
 * routes/overview.tsx → this page; phones get T3 (components/overview/phone).
 *
 * A greeting, "To do today" (most urgent first, at most six), a facts line,
 * where each exam is, and the attendance trend and at-risk widgets. Exam items
 * render only for people with exams:view; without it they are absent (no
 * refusal box). The date filters and the enrolment and staff widgets are gone
 * (they never reached the query, D9).
 */
import { useContext, useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ABACContext, usePermission } from '@edforge/abac'
import { BandAction, FactsLine, Figure, figureAttrs, PageHero, SectionCard, TodoCards, WidgetCard, WidgetErrorBoundaryV2, WidgetGrid, type TodoCard } from '@edforge/ui'
import { formatSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { BookOpen, ClipboardCheck, UserPlus } from 'lucide-react'
import { NoCurrentAcademicYearEmptyState } from '../components/common'
import { AttendanceTrendChart, AttendanceTrendChartFooter } from '../components/overview-v2/AttendanceTrendChart'
import { AtRiskStudentsCard, AtRiskStudentsCardFooter } from '../components/overview-v2/AtRiskStudentsCard'
import { ExamPipeline } from '../components/overview/ExamPipeline'
import { useAcademicsOverviewV2 } from '../hooks/useAcademicsOverviewV2'
import { useExamsContext } from '../hooks/useExamsContext'
import { useYearExams } from '../hooks/useExams'
import { useExamBuckets } from '../hooks/useExamBuckets'
import { buildTodoFeed, partOfDay, weekOfTerm, type TodoItem } from '../lib/overview/todo'
import { termContaining } from '../lib/exams/dates'
import { termOf } from '../lib/exams/list-view'
import { readyToPublish } from '../lib/exams/buckets'
import { useAcademicsI18n } from '../lib/i18n'
import { schoolMarked } from '../lib/school/attendance'
import { LOW_ATTENDANCE_THRESHOLD } from '@edforge/config/attendance'

export function OverviewToday() {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`moduleOverview.today.${key}`, o)
  const navigate = useNavigate()
  const ctx = useExamsContext()
  const settings = useSchoolSettings()
  const user = useContext(ABACContext)?.user
  const data = useAcademicsOverviewV2(ctx.schoolId)
  const canEnrol = usePermission('create', 'students', ctx.schoolId)
  const canTake = usePermission('create', 'attendance', ctx.schoolId)
  const canSeeCourses = usePermission('view', 'courses', ctx.schoolId)
  const year = useYearExams(ctx.schoolId, ctx.academicYearId, ctx.perms.view && !!ctx.academicYearId)
  const exams = useMemo(() => (ctx.perms.view ? (year.data?.items ?? []) : null), [ctx.perms.view, year.data])
  // Each publish card says how many result cards it holds (S4-05: the only result-card reads here).
  const { draftsWithoutPapers, draftCards } = useExamBuckets(exams, ctx.schoolId, ctx.perms, { countCards: true })

  if (!ctx.yearLoading && !ctx.year) return <div className="p-6"><NoCurrentAcademicYearEmptyState /></div>

  const term = termContaining(ctx.terms, ctx.today)
  const first = user?.displayName || user?.name?.split(' ')[0] || ''
  // The same date line as Home: "Friday, 18 Mangsir 2083 · Dec 4" (#752 CAL-3).
  const weekday = formatSchoolDate(ctx.today, 'weekday', { calendar: ctx.calendar, language: ctx.lang, secondary: true })
  const subtitle = [weekday, term ? k('termWeek', { term: term.name, week: weekOfTerm(term, ctx.today) }) : ''].filter(Boolean).join(' · ')
  const summary = data.overview.todayAttendanceSummary
  // The school's enrolled count, as Classrooms › Attendance and Students show it (#976 QA P0-2).
  const marked = schoolMarked(summary)
  const feed = buildTodoFeed({
    today: ctx.today,
    attendance: data.canViewAttendance && marked ? { recorded: marked.marked, total: marked.enrolled } : null,
    exams,
    draftCards,
    atRisk: data.canViewAttendance ? data.alerts.students.filter((s) => s.attendanceRate < LOW_ATTENDANCE_THRESHOLD) : null,
  })
  const openExam = (examId: string, tab?: string) => navigate({ to: '/exams/$examId', params: { examId }, search: (tab ? { tab } : {}) as never })
  const card = (item: TodoItem): TodoCard => {
    const v = item.values
    switch (item.kind) {
      case 'examEndsToday':
        return { id: item.id, tone: item.tone, title: k(v.late ? 'todo.endedTitle' : 'todo.endsTitle', { name: v.name }), body: k('todo.endsBody'), cta: k('todo.endsCta'), onClick: () => openExam(item.examId!, 'overview') }
      case 'resultsFailed':
        return { id: item.id, tone: item.tone, title: k('todo.failedTitle', { name: v.name }), body: k('todo.failedBody'), cta: k('todo.failedCta'), onClick: () => openExam(item.examId!, 'cards') }
      case 'publish':
        return { id: item.id, tone: item.tone, title: k('todo.publishTitle', { name: v.name }), body: v.count === null ? k('todo.publishBodyUncounted') : k('todo.publishBody', { count: v.count as number, plus: v.capped ? '+' : '' }), cta: k('todo.publishCta'), onClick: () => openExam(item.examId!, 'cards') }
      case 'attendance':
        return { id: item.id, tone: item.tone, title: k('todo.attendanceTitle'), body: <Figure name="marked" value={`${v.recorded}/${v.total}`}>{k('todo.attendanceBody', { recorded: formatNumber(v.recorded as number), total: formatNumber(v.total as number) })}</Figure>, cta: k('todo.attendanceCta'), onClick: () => navigate({ to: '/classrooms', search: { tab: 'attendance' } as never }) }
      case 'atRisk':
        return { id: item.id, tone: item.tone, title: k('todo.atRiskTitle', { count: v.count as number }), body: (v.more as number) > 0 ? k('todo.atRiskBodyMore', { names: v.names, count: v.more as number }) : k('todo.atRiskBody', { names: v.names }), cta: k('todo.atRiskCta'), onClick: () => navigate({ to: '/students', search: {} as never }) }
    }
  }
  const examsThisTerm = exams && term ? exams.filter((e) => termOf(e, ctx.terms)?.id === term.id).length : null
  const grades = data.overview.enrollmentByGradeLevel ? Object.keys(data.overview.enrollmentByGradeLevel).length : null

  return (
    <div className="flex min-h-full flex-col gap-6 p-6">
      <PageHero
        title={first ? k(`greeting.${partOfDay(settings?.timezone)}`, { name: first }) : k(`greetingPlain.${partOfDay(settings?.timezone)}`)}
        subtitle={subtitle}
        secondary={
          <>
            {canEnrol && <BandAction tone="blue" icon={<UserPlus className="h-4 w-4" />} onClick={() => navigate({ to: '/students/new', search: {} as never })}>{k('enrol')}</BandAction>}
            {/* Curriculum left the sidebar (S2-15): a header link until the overviews sprint. */}
            {canSeeCourses && <BandAction tone="violet" icon={<BookOpen className="h-4 w-4" />} onClick={() => navigate({ to: '/curriculum', search: {} as never })}>{k('curriculum')}</BandAction>}
            {canTake && <BandAction tone="primary" icon={<ClipboardCheck className="h-4 w-4" />} onClick={() => navigate({ to: '/classrooms', search: { tab: 'attendance' } as never })}>{k('takeAttendance')}</BandAction>}
          </>
        }
      />
      {/* One publish card per ready exam: the section carries the count the phone tile shows (L-23, S3-21). */}
      <section aria-labelledby="todo-today" className="flex flex-col gap-3" {...(exams && year.data ? figureAttrs('readyToPublish', exams.filter((e) => readyToPublish(e, draftCards)).length) : {})}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="todo-today" className="text-lg font-semibold text-[rgb(var(--text-primary))]">{k('todoTitle')}</h2>
          {feed.length > 0 && <span className="inline-flex h-6 items-center rounded-full bg-[rgb(var(--crayon-red-soft))] px-2 text-xs font-bold text-[rgb(var(--crayon-red-ink))]">{feed.length}</span>}
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('todoHelp')}</span>
        </div>
        {feed.length === 0 ? <p className="text-sm text-[rgb(var(--text-secondary))]">{data.overview.isLoading ? k('loading') : k('todoNone')}</p> : <TodoCards label={k('todoTitle')} items={feed.map(card)} />}
      </section>
      <FactsLine
        label={k('facts')}
        items={[
          ...(data.overview.totalEnrolled !== null ? [{ value: <Figure name="students" value={data.overview.totalEnrolled}>{formatNumber(data.overview.totalEnrolled)}</Figure>, label: k('factStudents') }] : []),
          ...(grades !== null ? [{ value: formatNumber(grades), label: k('factGrades') }] : []),
          ...(data.overview.activeSections !== null ? [{ value: <Figure name="classrooms" value={data.overview.activeSections}>{formatNumber(data.overview.activeSections)}</Figure>, label: k('factSections') }] : []),
          ...(data.canViewAttendance && data.trend.summary ? [{ value: `${Math.round(data.trend.summary.avg)}%`, label: k('factAttendance') }] : []),
          ...(examsThisTerm !== null ? [{ value: formatNumber(examsThisTerm), label: k('factExams') }] : []),
        ]}
      />
      {exams && (
        <SectionCard
          title={k('pipeline.title')}
          actions={<button type="button" className="text-sm font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline" onClick={() => navigate({ to: '/exams', search: {} as never })}>{k('pipeline.all')}</button>}
        >
          <ExamPipeline ctx={ctx} exams={exams} draftsWithoutPapers={draftsWithoutPapers} onOpen={(e) => openExam(e.examId)} />
        </SectionCard>
      )}
      {data.canViewAttendance && (
        <WidgetGrid>
          <WidgetCard title={t('moduleOverview.attendanceTrend.title')} iconSignature="metric_attendance" subtitle={t('moduleOverview.attendanceTrend.subtitle')} span={6} footer={<AttendanceTrendChartFooter />}>
            <WidgetErrorBoundaryV2 fallbackMessage={t('moduleOverview.errors.attendanceTrend')}>
              <AttendanceTrendChart chartData={data.trend.chartData} summary={data.trend.summary} isLoading={data.trend.isLoading} bare />
            </WidgetErrorBoundaryV2>
          </WidgetCard>
          <WidgetCard title={t('moduleOverview.atRisk.title')} iconSignature="atrisk" span={6} metric={t('moduleOverview.atRisk.total', { count: data.alerts.totalCount })} footer={<AtRiskStudentsCardFooter totalAtRisk={data.alerts.totalCount} />}>
            <WidgetErrorBoundaryV2 fallbackMessage={t('moduleOverview.errors.atRiskStudents')}>
              <AtRiskStudentsCard students={data.alerts.students} totalAtRisk={data.alerts.totalCount} isLoading={data.alerts.isLoading} bare />
            </WidgetErrorBoundaryV2>
          </WidgetCard>
        </WidgetGrid>
      )}
    </div>
  )
}

export default OverviewToday
