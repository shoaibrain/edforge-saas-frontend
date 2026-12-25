/**
 * A student's Today (design: shell/today/student). The student's test scores
 * and a boarder's evening are drawn there and have no read yet, so neither is
 * shown.
 */
import { useState } from 'react'
import { BookOpen, GraduationCap, Presentation } from 'lucide-react'
import { ErrorState, OfflineBanner, OverviewBell, OverviewSection, OverviewTask, Skeleton, SkeletonRow } from '@edforge/ui'
import { useFramePage } from '@edforge/config/dock-place'
import { schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { PortalRoleProvider } from '../../../lib/portal-role'
import { useSettings } from '../../../lib/shell-context'
import { useStudentIdentity } from '../../../hooks/useStudentIdentity'
import { PageTitle } from '../PageTitle'
import { longDay } from '../long-day'
import { useSchoolClock } from './useSchoolClock'
import { useStudentToday } from './useStudentToday'
import { useTermName } from './useTermName'

const EYEBROW_TILE = 'grid h-6 w-6 place-items-center rounded-[7px] bg-area-academics-tile text-on-badge [&>svg]:h-3.75 [&>svg]:w-3.75 [&>svg]:stroke-2'
const DAY_TITLE = 'Your day'
const COMING_UP_TITLE = 'Coming up'
/** The old portal page: the only way to attendance and grades until the student's own pages replace it. */
const RECORD = { title: 'Attendance and grades', href: '/student-portal' }

const weekday = (date: string) => new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
const shortDate = (date: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

interface Props {
  schoolId: string
  href: (target: string, params?: Readonly<Record<string, string>>) => string | null
}

function Loading() {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">Loading today…</p>
      <Skeleton className="mb-4.5 h-36 rounded-2xl" />
      <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
        {[0, 1, 2].map((i) => <SkeletonRow key={i} index={i} kind="today" lead="tile" />)}
      </div>
    </div>
  )
}

function Day({ schoolId, studentId, href }: Props & { studentId: string }) {
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const now = useSchoolClock(settings.timezone)
  const { day, due } = useStudentToday(schoolId, studentId, today, now, settings.timezone ?? undefined)
  // The student's Calendar lists no classes of their own, so the rest of the day opens here.
  const [wholeDay, setWholeDay] = useState(false)
  const seeDay = href('calendar/day')
  const view = day.state === 'ready' ? day.view : null

  return (
    <>
      {day.state === 'loading' && <Loading />}
      {day.state === 'failed' && (
        <OverviewSection title={DAY_TITLE} rows={[]} error={<ErrorState size="inline" title="Couldn't load your timetable. The rest of Today is up to date." onRetry={day.retry} />} />
      )}
      {view?.card && (
        <OverviewTask
          eyebrow={<><span aria-hidden="true" className={EYEBROW_TILE}><Presentation /></span>{view.card.eyebrow}</>}
          title={view.card.title}
          figure
          line={view.card.line}
          extra={view.bell && <OverviewBell mine {...view.bell} />}
        />
      )}
      {view?.day && (
        <OverviewSection
          title={DAY_TITLE}
          summary={view.day.summary}
          rows={(wholeDay ? view.day.all : view.day.rows).map((r) => ({ key: r.key, date: { day: r.time, date: r.per, now: r.now }, title: r.title, sub: r.sub, href: seeDay ?? undefined }))}
          foot={view.day.more > 0 ? { text: wholeDay ? undefined : `${view.day.more} more today`, label: wholeDay ? 'Show less' : 'See the day', onSelect: () => setWholeDay((open) => !open) } : undefined}
        />
      )}
      <OverviewSection
        title={RECORD.title}
        rows={[{ key: 'record', lead: <GraduationCap aria-hidden="true" className="h-4.5 w-4.5" />, title: 'Your attendance and grades', sub: 'Attendance rate, grade average and courses', href: RECORD.href }]}
      />
      {due.state === 'failed' && (
        <OverviewSection title={COMING_UP_TITLE} rows={[]} error={<ErrorState size="inline" title="Couldn't load what's coming up. The rest of Today is up to date." />} />
      )}
      {due.state === 'ready' && (
        <OverviewSection
          title={COMING_UP_TITLE}
          summary={due.days.length ? undefined : 'Nothing is due this week.'}
          rows={due.days.map((d) => ({ key: d.date, lead: <BookOpen aria-hidden="true" className="h-4.5 w-4.5" />, title: d.title, sub: `${weekday(d.date)}, ${shortDate(d.date)} · ${d.sub}`, href: seeDay ?? undefined }))}
        />
      )}
    </>
  )
}

function Student({ schoolId, href }: Props) {
  useFramePage()
  const { t } = useTranslation('portal')
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const term = useTermName(schoolId, today)
  const { studentId, isLoading, error, refetch } = useStudentIdentity()

  return (
    <>
      <PageTitle title="Today" line={term ? <>{longDay(today)} <span className="text-text-tertiary">· {term}</span></> : longDay(today)} />
      <div data-page-offline="" className="contents">
        <OfflineBanner className="mb-5" />
      </div>
      {isLoading && <Loading />}
      {!!error && <ErrorState size="page" title="Couldn't load your record" onRetry={() => void refetch()} />}
      {!isLoading && !error && !studentId && <ErrorState size="page" title={t('noStudent.title')} description={t('noStudent.body')} />}
      {studentId && <Day schoolId={schoolId} studentId={studentId} href={href} />}
    </>
  )
}

export function StudentPage(props: Props) {
  return (
    <PortalRoleProvider value="Student">
      <Student {...props} />
    </PortalRoleProvider>
  )
}
