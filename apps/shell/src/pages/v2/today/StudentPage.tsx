/**
 * A student's Today (design: shell/today/student). Latest scores shows final
 * marks only; the design's test scores and a boarder's evening have no read
 * yet.
 */
import { useState } from 'react'
import { FileText, House, Presentation } from 'lucide-react'
import { ErrorState, OfflineBanner, OverviewBell, OverviewPair, OverviewSection, OverviewTask, Skeleton, SkeletonRow } from '@edforge/ui'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useFramePage } from '@edforge/config/dock-place'
import { schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { PortalRoleProvider } from '../../../lib/portal-role'
import { useStudentIdentity } from '../../../hooks/useStudentIdentity'
import { useSchoolZone } from '../../../hooks/useSchoolZone'
import { PageTitle } from '../PageTitle'
import { longDay } from '../long-day'
import { useSchoolClock } from './useSchoolClock'
import { useMyRoom } from './useMyRoom'
import { NoSchool } from './NoSchool'
import { useStudentToday } from './useStudentToday'
import { useTermName, useTerms } from './useTermName'
import { dayHref } from './day-href'

const EYEBROW_TILE = 'grid h-6 w-6 place-items-center rounded-[7px] bg-area-academics-tile text-on-badge [&>svg]:h-3.75 [&>svg]:w-3.75 [&>svg]:stroke-2'
const DAY_TITLE = 'Your day'
const COMING_UP_TITLE = 'Coming up'
const SCORES_TITLE = 'Latest scores'
/** The old portal page, still the way to every mark and to attendance until the student's own pages replace it. */
const SEE_ALL = { label: 'See all', href: '/student-portal' }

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
  const { zone, unread } = useSchoolZone()
  const today = schoolToday(zone)
  const now = useSchoolClock(zone)
  const { day, due, scores } = useStudentToday(schoolId, studentId, today, now, zone, unread)
  // The student's Calendar lists no classes of their own, so the rest of the day opens here.
  const [wholeDay, setWholeDay] = useState(false)
  const seeDay = href('calendar/day')
  const terms = useTerms(schoolId).data
  const view = day.state === 'ready' ? day.view : null

  return (
    <>
      {day.state === 'loading' && <Loading />}
      {day.state === 'no-school' && <NoSchool />}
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
      <OverviewPair>
        {view?.day && (
          <OverviewSection
            title={DAY_TITLE}
            summary={view.day.summary}
            rows={(wholeDay ? view.day.all : view.day.rows).map((r) => ({ key: r.key, date: r.time ? { day: r.time, date: r.per, now: r.now } : undefined, title: r.title, sub: r.sub, href: seeDay ?? undefined }))}
            foot={view.day.more > 0 ? { text: wholeDay ? undefined : `${view.day.more} more today`, label: wholeDay ? 'Show less' : 'See the day', href: seeDay ?? undefined, onSelect: () => setWholeDay((open) => !open) } : undefined}
          />
        )}
        {scores.state === 'failed' && (
          <OverviewSection title={SCORES_TITLE} link={SEE_ALL} error={<ErrorState size="inline" title="Couldn't load your marks. The rest of Today is up to date." />} />
        )}
        {scores.state === 'ready' && scores.rows.length === 0 && (
          <OverviewSection title={SCORES_TITLE} link={SEE_ALL}>
            <p className="m-0 text-sm leading-5.5 text-text-secondary">No final marks yet. One shows here once your teacher publishes it.</p>
          </OverviewSection>
        )}
        {scores.state === 'ready' && scores.rows.length > 0 && (
          <OverviewSection
            title={SCORES_TITLE}
            rows={scores.rows.map((r) => ({
              key: r.key,
              lead: <FileText aria-hidden="true" className="h-4.5 w-4.5" />,
              title: r.title,
              sub: [terms?.find((t) => t.id === r.termId)?.name, r.day && shortDate(r.day)].filter(Boolean).join(' · ') || undefined,
              value: r.value,
              strong: true,
              href: SEE_ALL.href,
            }))}
            foot={{ text: 'This school year', ...SEE_ALL }}
          />
        )}
      </OverviewPair>
      {due.state === 'failed' && (
        <OverviewSection title={COMING_UP_TITLE} rows={[]} error={<ErrorState size="inline" title="Couldn't load what's coming up. The rest of Today is up to date." />} />
      )}
      {due.state === 'ready' && (
        <OverviewSection
          title={COMING_UP_TITLE}
          summary={due.days.length ? undefined : 'Nothing is due this week.'}
          rows={due.days.map((d) => ({ key: d.date, date: { day: 'All day', date: weekday(d.date) }, title: d.title, sub: d.sub, href: dayHref(seeDay, d.date) }))}
        />
      )}
    </>
  )
}

/** The way to the student's room, for a boarder at a school with the family view on. */
function MyRoomLink({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  const { t } = useTranslation('portal')
  const { isOn } = useFeatureSwitches()
  const room = useMyRoom(schoolId, isOn('acadResidential') && isOn('acadResidentialFamily') ? studentId : null).data?.room
  if (!room) return null
  return (
    <OverviewSection
      title={t('myRoom.residence')}
      rows={[{ key: 'room', lead: <House aria-hidden="true" className="h-4.5 w-4.5" />, title: t('myRoom.title'), sub: t('myRoom.room', { room: room.roomName }), href: '/home?view=my-room' }]}
    />
  )
}

function Student({ schoolId, href }: Props) {
  useFramePage()
  const { t } = useTranslation('portal')
  const { zone } = useSchoolZone()
  const today = schoolToday(zone)
  const term = useTermName(schoolId, today)
  const { studentId, isLoading, error, refetch } = useStudentIdentity()

  return (
    <>
      <PageTitle today title="Today" line={term ? <>{longDay(today)} <span className="text-text-tertiary">· {term}</span></> : longDay(today)} />
      <div data-page-offline="" className="contents">
        <OfflineBanner className="mb-5" />
      </div>
      {isLoading && <Loading />}
      {!!error && <ErrorState size="page" title="Couldn't load your record" onRetry={() => void refetch()} />}
      {!isLoading && !error && !studentId && <ErrorState size="page" title={t('noStudent.title')} description={t('noStudent.body')} />}
      {studentId && <Day schoolId={schoolId} studentId={studentId} href={href} />}
      {studentId && <MyRoomLink schoolId={schoolId} studentId={studentId} />}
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
