/**
 * A teacher's Today (lens "teacher", TD-3): the next class as the card with
 * the bell under it, the usual jobs, and "Your day". What isn't read yet
 * stays off; a button shows only where its page exists on uat (TD-1).
 */
import { useMemo } from 'react'
import { BookOpen, Presentation } from 'lucide-react'
import { Avatar, buttonVariants, ErrorState, JobChip, OverviewBell, OverviewPair, OverviewSection, OverviewTask, Skeleton, SkeletonRow } from '@edforge/ui'
import { schoolToday } from '@edforge/date-utils'
import { useFramePage } from '@edforge/config/dock-place'
import { useSettings } from '../../../lib/shell-context'
import { useSchoolClock } from './useSchoolClock'
import { useTeacherToday } from './useTeacherToday'
import { useTermName } from './useTermName'
import type { PlaceHref } from './LeaderPage'
import { PageTitle } from '../PageTitle'
import { longDay } from '../long-day'

const DAY_TITLE = 'Your day'


// The design's .ef-tile glyph is white in every theme; --on-tint turns dark, --on-badge stays white.
const EYEBROW_TILE = 'grid h-6 w-6 place-items-center rounded-[7px] bg-area-academics-tile text-on-badge [&>svg]:h-3.75 [&>svg]:w-3.75 [&>svg]:stroke-2'

export function TeacherPage({ schoolId, href }: { schoolId: string; href: PlaceHref }) {
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  useFramePage()
  const now = useSchoolClock(settings.timezone)
  const read = useTeacherToday(schoolId, today, now, settings.timezone ?? undefined)
  const term = useTermName(schoolId, today)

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
      <PageTitle title="Today" line={term ? `${longDay(today)} · ${term}` : longDay(today)} />
      {body}
    </>
  )
}
