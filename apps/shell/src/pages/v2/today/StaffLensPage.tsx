/**
 * The nurse's and counselor's Today (design shell/today, those lenses), with
 * only the blocks the server can fill. The nurse's health room, the health
 * notes and the counselor's meetings join when their reads exist.
 */
import { useMemo, useRef } from 'react'
import { useAttendanceFollowUps } from '@edforge/api-client/hooks'
import { Avatar, ErrorState, OfflineBanner, OverviewSection, useOnlineStatus } from '@edforge/ui'
import { schoolToday } from '@edforge/date-utils'
import { useFramePage } from '@edforge/config/dock-place'
import { useSchoolZone } from '../../../hooks/useSchoolZone'
import { useAuthStore } from '../../../stores/auth.store'
import { PageTitle } from '../PageTitle'
import { longDay } from '../long-day'
import type { PlaceHref } from './LeaderPage'
import { COMING_UP_TITLE } from './model/coming-up'
import { followUpRows } from './model/follow-ups'
import { clock, plural } from './model/words'
import { useComingUp } from './useComingUp'
import { useSchoolClock } from './useSchoolClock'
import { useTermName } from './useTermName'
import { TodayLoading } from './TodayLoading'

const FOLLOW_UP_TITLE = 'To follow up'
// Neither lens teaches: what is coming up is what names them, or the whole staff.
const NO_CLASSES = { grades: new Set<string>(), periodAt: () => undefined }

export function StaffLensPage({ lens, schoolId, href }: { lens: 'nurse' | 'counselor'; schoolId: string; href: PlaceHref }) {
  const { zone } = useSchoolZone()
  const today = schoolToday(zone)
  useFramePage()
  const now = useSchoolClock(zone)
  const term = useTermName(schoolId, today)
  const userId = useAuthStore((s) => s.user?.id)
  const follow = useAttendanceFollowUps(schoolId, { canRead: lens === 'counselor' })
  const up = useComingUp(schoolId, today, now, userId ?? '', NO_CLASSES, { withExams: false })
  const followed = useMemo(() => (follow.data ? followUpRows(follow.data) : []), [follow.data])
  // The time the page's figures are from: the last moment it was read while online.
  const online = useOnlineStatus()
  const readAt = useRef<string | null>(null)
  if (online && up.state === 'ready') readAt.current = now
  const loading = up.state === 'loading' || follow.state === 'loading'
  // A refresh that failed, or a page that is short, is not the whole list: it can never read as empty.
  const short = follow.stale || !!follow.data?.partial || !!follow.data?.hasMore
  const noList = follow.state === 'failed' || (follow.state === 'ready' && short && followed.length === 0)
  const calendar = href('calendar/week') ?? href('calendar/day')

  return (
    <>
      <PageTitle dated title="Today" line={term ? <>{longDay(today)} <span className="text-text-tertiary">· {term}</span></> : longDay(today)} />
      {/* The page draws its own offline line, so the shell draws none (AppShell `data-page-offline`). */}
      <div data-page-offline="" className="contents">
        <OfflineBanner since={readAt.current ? clock(readAt.current) : undefined} className="mb-5" />
      </div>
      {loading ? (
        <TodayLoading label="Loading today…" jobs={lens === 'nurse'} lists={lens === 'nurse' ? [{ title: 'Needs you', lead: 'tile', rows: 2 }, { title: 'Coming up', lead: 'tile', rows: 3 }] : [{ title: 'Your day', lead: 'tile', rows: 3 }, { lead: 'avatar', rows: 3 }]} />
      ) : (
        <>
          {noList && (
            <OverviewSection title={FOLLOW_UP_TITLE} rows={[]} error={<ErrorState size="inline" title="Couldn't load who needs following up. The rest of Today is up to date." onRetry={() => void follow.refetch()} />} />
          )}
          {!noList && follow.state === 'ready' && follow.data && (
            <OverviewSection
              title={FOLLOW_UP_TITLE}
              // Only absences are read (referrals and students who ask are not recorded yet), so the empty line speaks of absences alone.
              summary={
                followed.length === 0 ? 'No absences are waiting for a note.'
                : follow.stale || follow.data.partial ? 'This list may be missing students.'
                : follow.data.hasMore ? `${followed.length} of ${plural(follow.data.total, 'student')}.`
                : undefined
              }
              rows={followed.map((r) => ({
                key: r.studentId, round: true, lead: <Avatar name={r.name} personKind="student" />, title: r.title, sub: r.sub, subTone: 'warning' as const,
                href: href('student-record', { studentId: r.studentId }) ?? undefined,
              }))}
            />
          )}
          {up.state === 'failed' && (
            <OverviewSection title={COMING_UP_TITLE} rows={[]} error={<ErrorState size="inline" title="Couldn't load what's coming up. The rest of Today is up to date." onRetry={up.retry} />} />
          )}
          {up.state === 'ready' && up.view && (
            <OverviewSection
              title={COMING_UP_TITLE}
              summary={`Your next ${plural(up.view.rows.length, 'thing')}${lens === 'counselor' ? ' outside meetings' : ''}.`}
              rows={up.view.rows.map((r) => ({ key: r.key, date: { day: r.time, date: r.per }, title: r.title, sub: r.sub, href: href('calendar/day') ?? undefined }))}
              foot={calendar ? { text: `${up.view.count} events in the next 7 days`, label: 'See the calendar', href: calendar } : undefined}
            />
          )}
        </>
      )}
    </>
  )
}
