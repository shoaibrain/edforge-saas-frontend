/**
 * The nurse's and counselor's Today (design shell/today, those lenses), with
 * only the blocks the server can fill. The nurse's health room, the health
 * notes and the counselor's meetings join when their reads exist.
 */
import { useRef } from 'react'
import { Avatar, ErrorState, OfflineBanner, OverviewSection, Skeleton, useOnlineStatus } from '@edforge/ui'
import { schoolToday } from '@edforge/date-utils'
import { useFramePage } from '@edforge/config/dock-place'
import { useSchoolZone } from '../../../hooks/useSchoolZone'
import { useAuthStore } from '../../../stores/auth.store'
import { PageTitle } from '../PageTitle'
import { longDay } from '../long-day'
import type { PlaceHref } from './LeaderPage'
import { COMING_UP_TITLE } from './model/coming-up'
import { clock, plural } from './model/words'
import { useComingUp } from './useComingUp'
import { useCounselorFollowUps } from './useCounselorFollowUps'
import { useSchoolClock } from './useSchoolClock'
import { useTermName } from './useTermName'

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
  const follow = useCounselorFollowUps(schoolId, { canRead: lens === 'counselor' })
  const up = useComingUp(schoolId, today, now, userId ?? '', NO_CLASSES, { withExams: false })
  // The time the page's figures are from: the last moment it was read while online.
  const online = useOnlineStatus()
  const readAt = useRef<string | null>(null)
  if (online && up.state === 'ready') readAt.current = now
  const loading = up.state === 'loading' || follow.loading
  const calendar = href('calendar/week') ?? href('calendar/day')

  return (
    <>
      <PageTitle dated title="Today" line={term ? <>{longDay(today)} <span className="text-text-tertiary">· {term}</span></> : longDay(today)} />
      {/* The page draws its own offline line, so the shell draws none (AppShell `data-page-offline`). */}
      <div data-page-offline="" className="contents">
        <OfflineBanner since={readAt.current ? clock(readAt.current) : undefined} className="mb-5" />
      </div>
      {loading ? (
        <div aria-busy="true">
          <p className="sr-only" role="status">Loading today…</p>
          <Skeleton className="mb-4.5 h-36 rounded-2xl" />
        </div>
      ) : (
        <>
          {follow.failed && (
            <OverviewSection title={FOLLOW_UP_TITLE} rows={[]} error={<ErrorState size="inline" title="Couldn't load who needs following up. The rest of Today is up to date." onRetry={follow.retry} />} />
          )}
          {follow.list && (
            <OverviewSection
              title={FOLLOW_UP_TITLE}
              summary={follow.list.summary}
              rows={follow.list.rows.map((r) => ({
                key: r.studentId, round: true, lead: <Avatar name={r.name} personKind="student" />, title: r.title, sub: r.sub, subTone: r.flagged ? 'warning' as const : undefined,
                href: href('student-record', { studentId: r.studentId }) ?? undefined,
              }))}
              foot={follow.list.foot && { ...follow.list.foot, href: href('students') ?? undefined }}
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
