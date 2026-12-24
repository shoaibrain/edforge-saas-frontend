/**
 * A teacher's Today (lens "teacher", TD-3): the next class as the card with
 * the bell under it, the usual jobs, and "Your day". What isn't read yet
 * stays off; a button shows only where its page exists on uat (TD-1).
 */
import { useMemo, useRef } from 'react'
import { BookOpen, FileText, Presentation } from 'lucide-react'
import { useOwnPapers } from '@edforge/api-client/hooks'
import { Avatar, buttonVariants, ErrorState, JobChip, OfflineBanner, OverviewBell, OverviewNeeds, OverviewPair, OverviewSection, OverviewTask, Skeleton, SkeletonRow, useOnlineStatus } from '@edforge/ui'
import { schoolToday } from '@edforge/date-utils'
import { useFramePage } from '@edforge/config/dock-place'
import { useSettings } from '../../../lib/shell-context'
import { useSchoolClock } from './useSchoolClock'
import { useTeacherToday } from './useTeacherToday'
import { useTermName } from './useTermName'
import type { PlaceHref } from './LeaderPage'
import { PageTitle } from '../PageTitle'
import { longDay } from '../long-day'
import { useAuthStore } from '../../../stores/auth.store'
import { PAPERS_TITLE, yourPapers } from './model/your-papers'
import { COMING_UP_TITLE } from './model/coming-up'
import { useComingUp } from './useComingUp'
import { clock } from './model/words'

const DAY_TITLE = 'Your day'


const PEOPLE_TILE = <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-people-soft text-area-people-ink"><FileText aria-hidden="true" /></span>

// The design's .ef-tile glyph is white in every theme; --on-tint turns dark, --on-badge stays white.
const EYEBROW_TILE = 'grid h-6 w-6 place-items-center rounded-[7px] bg-area-academics-tile text-on-badge [&>svg]:h-3.75 [&>svg]:w-3.75 [&>svg]:stroke-2'

export function TeacherPage({ schoolId, href }: { schoolId: string; href: PlaceHref }) {
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  useFramePage()
  const now = useSchoolClock(settings.timezone)
  const read = useTeacherToday(schoolId, today, now, settings.timezone ?? undefined)
  // The time the page's figures are from: the last moment the day was read while online.
  const online = useOnlineStatus()
  const readAt = useRef<string | null>(null)
  if (online && read.state === 'ready') readAt.current = now
  const term = useTermName(schoolId, today)
  const userId = useAuthStore((s) => s.user?.id)
  const ownPapers = useOwnPapers(schoolId, userId ?? '')
  // The server lets only the school add a paper, so a teacher gets no "Add your new license" (TD-1).
  const papers = useMemo(() => yourPapers(ownPapers.data?.items, today), [ownPapers.data, today])
  const up = useComingUp(schoolId, today, now, userId ?? '', read.state === 'ready' ? read.context : undefined)
  const seeWeek = href('calendar/week')

  const body = useMemo(() => {
    if (read.state === 'loading') {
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
    if (read.state === 'failed') {
      return (
        <OverviewSection title={DAY_TITLE} rows={[]} error={<ErrorState size="inline" title="Couldn't load your timetable. The rest of Today is up to date." onRetry={read.retry} />} />
      )
    }
    if (read.state === 'no-school') return null
    const { card, bell, day } = read.view
    const home = read.homeroom
    const openClass = home && href('classroom/stream', { sectionId: home.sectionId })
    const roll = card?.takeAttendance ? href('take-attendance/roll#period', { sectionId: card.sectionId }) : null
    const homework = card && href('classroom/stream', { sectionId: card.sectionId })
    const seeDay = href('calendar/day')
    return (
      <>
        {card && (
          <OverviewTask
            eyebrow={<><span aria-hidden="true" className={EYEBROW_TILE}><Presentation /></span>{card.eyebrow}</>}
            title={card.title}
            figure
            line={card.line}
            extra={bell && <OverviewBell mine {...bell} />}
            action={roll && <a className={buttonVariants({ variant: 'filled' })} href={roll}>Take attendance</a>}
          />
        )}
        {homework && (
          <nav aria-label="Your usual jobs" className="mb-4.5 flex flex-wrap gap-2">
            <JobChip href={homework} icon={<BookOpen aria-hidden="true" />}>Give homework</JobChip>
          </nav>
        )}
        {day && (
          <OverviewPair>
            <OverviewSection
              title={DAY_TITLE}
              summary={day.summary}
              rows={day.rows.map((r) => ({
                key: r.key, date: { day: r.time, date: r.per, now: r.now }, title: r.title, sub: r.sub,
                href: href('classroom/stream', { sectionId: r.sectionId }) ?? undefined,
              }))}
              foot={day.more > 0 && seeDay ? { text: `${day.more} more today`, label: 'See the day', href: seeDay } : undefined}
            />
            {home && (
              <OverviewSection
                title={home.view.title}
                summary={home.view.summary}
                rows={home.view.rows.map((r) => ({
                  key: r.key, round: true, lead: <Avatar name={r.name} personKind="student" />, title: r.name, sub: r.sub, subTone: r.warning ? 'warning' as const : undefined,
                  href: href('student-record', { studentId: r.studentId }) ?? undefined,
                }))}
                foot={openClass ? { text: home.view.foot, label: `Open ${home.view.title.replace('Your class, ', '')}`, href: openClass } : undefined}
              />
            )}
          </OverviewPair>
        )}
      </>
    )
  }, [read, href])

  return (
    <>
      <PageTitle title="Today" line={term ? <>{longDay(today)} <span className="text-text-tertiary">· {term}</span></> : longDay(today)} />
      {/* The page draws its own offline line, so the shell draws none (AppShell `data-page-offline`). */}
      <div data-page-offline="" className="contents">
        <OfflineBanner since={readAt.current ? clock(readAt.current) : undefined} className="mb-5" />
      </div>
      {body}
      {read.state !== 'loading' && (
        <OverviewNeeds title={PAPERS_TITLE} rows={papers.map((p) => ({ key: p.key, tile: PEOPLE_TILE, title: p.title, sub: p.sub }))} />
      )}
      {up.state === 'failed' && (
        <OverviewSection title={COMING_UP_TITLE} rows={[]} error={<ErrorState size="inline" title="Couldn't load what's coming up. The rest of Today is up to date." onRetry={up.retry} />} />
      )}
      {up.state === 'ready' && up.view && (
        <OverviewSection
          title={COMING_UP_TITLE}
          summary={up.view.summary}
          rows={up.view.rows.map((r) => ({ key: r.key, date: { day: r.time, date: r.per }, title: r.title, sub: r.sub, href: href('calendar/day') ?? undefined }))}
          foot={seeWeek ? { text: `${up.view.count} events in the next 7 days`, label: 'See the calendar', href: seeWeek } : undefined}
        />
      )}
    </>
  )
}
