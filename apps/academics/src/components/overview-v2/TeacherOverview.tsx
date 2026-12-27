/**
 * The Academics overview for a teacher (design academics/overview): their
 * homeroom, their day and the scores still to finish.
 */
import { Link } from '@tanstack/react-router'
import { BookOpen, ChevronRight, ClipboardList, PenLine, Users } from 'lucide-react'
import { useAcadFlag, usePermission } from '@edforge/abac'
import { useSectionDay, useSectionRoster, useSectionsSummary, useTimetable } from '@edforge/api-client/hooks'
import { useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { ErrorState, MobilePageFrame, OfflineBanner, Skeleton, StatusWord, buttonVariants, cn, focusRing, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { useCurrentAcademicYear, useGradingPeriods } from '../../hooks/useSchool'
import { useScoring } from '../school/classes/useScoresDue'
import { homeroomLine } from './model'
import { useWords } from './words'

const card = 'rounded-2xl bg-background-secondary'
const job = cn(buttonVariants({ variant: 'gray' }), 'gap-2 no-underline')
const head = 'm-0 mb-2 px-1 text-phone-footnote font-semibold'
const rowLine = 'flex min-h-14 items-center gap-3 border-t-[0.5px] border-separator px-4 py-2.5 first:border-t-0'

export function TeacherOverview() {
  const w = useWords()
  const phone = useIsPhone()
  const online = useOnlineStatus()
  const schoolId = useActiveSchoolId() || ''
  const today = useSchoolToday()
  const year = useCurrentAcademicYear(schoolId, !!schoolId)
  const yearId = year.data?.yearId ?? ''
  const terms = useGradingPeriods(schoolId, yearId, !!yearId)
  const term = (terms.data ?? []).find((p) => p.startDate && p.endDate && p.startDate.slice(0, 10) <= today && today <= p.endDate.slice(0, 10))

  const classes = useSectionsSummary(schoolId, { mine: true, date: today })
  const day = useTimetable(schoolId, { mine: true }, today)
  const mine = classes.data?.items ?? []
  // The homeroom is the teacher's class with no course: the one that keeps the day's register.
  const home = mine.find((s) => !s.courseId)
  const roster = useSectionRoster(schoolId, home?.sectionId, { date: today, canRead: !!home })
  const marks = useSectionDay(schoolId, home?.sectionId, today, { canRead: !!home })
  const canScore = usePermission('edit', 'exam-scores')
  const scoring = useScoring(schoolId, yearId, useAcadFlag('acadScoreSheets') && canScore && mine.length > 0)

  const timeZone = useSchoolSettings()?.timezone
  const now = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date())
  const all = day.data?.periods ?? []
  // What is over has left the list: the day reads from the lesson on now.
  const periods = all.filter((p) => !p.endTime || p.endTime > now)

  const ids = new Set(mine.map((s) => s.sectionId))
  const sheets = scoring.flatMap((exam) =>
    exam.items
      .filter((s) => ids.has(s.sectionId))
      .map((s) => {
        const own = mine.find((m) => m.sectionId === s.sectionId)
        const total = s.progress.students - s.progress.notTaking
        const left = s.state === 'entering' && s.allowed.includes('edit') ? total - s.progress.entered : 0
        return { key: `${exam.examId}:${s.examCourseId}:${s.sectionId}:${s.part}`, examId: exam.examId, total, entered: s.progress.entered, left, title: [exam.examName, s.courseName ?? own?.courseName, s.partLabel, s.sectionName ?? own?.sectionName].filter(Boolean).join(' · ') }
      }),
  )
  const due = sheets.find((s) => s.left > 0)

  const names = new Map((roster.data?.students ?? []).map((s) => [s.studentId, s.studentName]))
  const read = marks.state === 'ready' ? (marks.data?.items ?? []).map((m) => ({ studentId: m.studentId, status: m.status, studentName: m.studentName ?? names.get(m.studentId) })) : null
  const room = all.find((p) => p.sectionId === home?.sectionId)?.room

  const failed = classes.state === 'failed' && day.state === 'failed'
  const loading = year.isLoading || classes.state === 'loading' || day.state === 'loading'

  const body = loading ? (
    <div aria-busy="true">
      <p className="sr-only" role="status">{w.t('loading', 'Loading the overview…')}</p>
      <Skeleton className="mb-6 h-36 w-full rounded-2xl" />
      <Skeleton className="h-56 w-full rounded-2xl" />
    </div>
  ) : failed ? (
    <ErrorState title={w.t('errorTitle', "Today's Academics couldn't load")} description={w.t('errorBody', "The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again.")} onRetry={() => { classes.refetch(); day.refetch() }} />
  ) : (
    <>
      {home && (
        <>
          <section aria-labelledby="homeroom" className={cn(card, 'p-5')}>
            <p className="m-0 text-phone-footnote text-text-secondary">{[w.t('yourHomeroom', 'Your homeroom'), room].filter(Boolean).join(' · ')}</p>
            <h2 id="homeroom" className="ef-display m-0 mt-1 text-2xl font-[650] leading-8">{home.sectionName}</h2>
            <p className="m-0 mt-1 text-sm text-text-secondary">{homeroomLine(home.studentCount, read, w)}</p>
            <Link to="/classrooms/$sectionId" params={{ sectionId: home.sectionId }} className={cn(buttonVariants(), 'mt-3 gap-2 no-underline max-md:flex max-md:w-full max-md:justify-center')}>
              <Users aria-hidden="true" className="size-4" />
              {w.t('openClass', 'Open {{name}}', { name: (home.sectionName ?? '').replace(/^Grade\s+/, '') })}
            </Link>
          </section>
          <div className="mb-6 mt-3 flex flex-wrap gap-2">
            {due && <Link to="/exams/$examId" params={{ examId: due.examId }} className={job}><ClipboardList aria-hidden="true" className="size-4" />{w.t('enterScores', 'Enter scores')}</Link>}
            <Link to="/classrooms/$sectionId" params={{ sectionId: home.sectionId }} search={{ tab: 'classwork' } as never} className={job}><BookOpen aria-hidden="true" className="size-4" />{w.t('setHomework', 'Set homework')}</Link>
          </div>
        </>
      )}
      <div className={cn('grid items-start gap-6', sheets.length > 0 && 'lg:grid-cols-2')}>
        <section aria-labelledby="your-day">
          <h2 id="your-day" className={head}>{w.t('yourDay', 'Your day')}</h2>
          <div className={card}>
            {day.state === 'failed' ? (
              <p className={cn(rowLine, 'm-0 text-sm text-text-secondary')}>{w.t('timetableFailed', 'Your timetable couldn’t load.')}</p>
            ) : periods.length === 0 ? (
              <p className={cn(rowLine, 'm-0 text-sm text-text-secondary')}>{all.length ? w.t('noMore', 'No more classes today.') : w.t('noClasses', 'No classes today.')}</p>
            ) : (
              periods.map((p) => (
                <Link key={`${p.classPeriodId}:${p.sectionId}`} to="/classrooms/$sectionId" params={{ sectionId: p.sectionId }} className={cn(rowLine, 'text-inherit no-underline', focusRing)}>
                  <span className="w-16 flex-none text-phone-footnote font-semibold tabular-nums">{p.startTime ? w.clock(p.startTime) : ''}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-phone-subhead font-semibold">{[p.sectionName, p.courseName].filter(Boolean).join(' · ')}</span>
                    {p.room && <span className="block text-sm text-text-secondary">{p.room}</span>}
                  </span>
                  {p.startTime && p.endTime && p.startTime <= now && now < p.endTime && <StatusWord tone="neutral" glyph={null} label={w.t('now', 'Now')} />}
                  <ChevronRight aria-hidden="true" className="size-4 flex-none text-text-tertiary" />
                </Link>
              ))
            )}
          </div>
        </section>
        {sheets.length > 0 && (
          <section aria-labelledby="to-finish">
            <h2 id="to-finish" className={head}>{w.t('scoresToFinish', 'Scores to finish')}</h2>
            <div className={card}>
              {sheets.map((s) => (
                <div key={s.key} className={cn(rowLine, 'flex-wrap')}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-phone-subhead font-semibold">{s.title}</span>
                    <span className={cn('block text-sm tabular-nums', s.left > 0 ? 'text-[rgb(var(--state-warning-fg))]' : 'text-text-secondary')}>{s.entered >= s.total ? w.t('allEntered', 'All {{n}} entered', { n: w.num(s.total) }) : w.t('someEntered', '{{entered}} of {{total}} entered', { entered: w.num(s.entered), total: w.num(s.total) })}</span>
                  </span>
                  {s.left > 0 ? (
                    <Link to="/exams/$examId" params={{ examId: s.examId }} className={job}><PenLine aria-hidden="true" className="size-4" />{w.t('enterLast', 'Enter the last {{n}}', { n: w.num(s.left) })}</Link>
                  ) : (
                    s.entered >= s.total && <StatusWord tone="success" label={w.t('done', 'Done')} />
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  )

  const line = [w.long(today), term?.name].filter(Boolean).join(' · ')
  const banner = !online && <OfflineBanner />
  if (phone) {
    return (
      <MobilePageFrame title={w.t('title', 'Academics')} chrome="root">
        <p className="m-0 mb-3 text-text-secondary">{line}</p>
        {banner}
        {body}
      </MobilePageFrame>
    )
  }
  return (
    <div data-page="academics-overview" className="min-h-full px-8 pb-8 pt-2">
      <h1 className="ef-display m-0 text-3xl font-[650] leading-9">{w.t('title', 'Academics')}</h1>
      <p className="mb-5 mt-1 text-sm text-text-secondary">{line}</p>
      {banner}
      {body}
    </div>
  )
}
