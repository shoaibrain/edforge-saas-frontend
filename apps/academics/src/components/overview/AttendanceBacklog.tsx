/**
 * "Past days not marked" on the Academics overview (#1628 R4B-4): the school
 * days in the school's backlog window (School profile › Attendance rules)
 * with classrooms that owed attendance and have none. Each classroom opens
 * its attendance on that day. One read; left out when every classroom is
 * marked, when the person may not see attendance, or on a server without
 * the view. When the server cannot read the window right now it says so,
 * rather than claiming nothing is missing.
 */
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { OverviewPanel, cn, focusRing } from '@edforge/ui'
import { getAttendanceBacklog } from '../../services/academics.service'
import { backlogOf } from '../../lib/overview/attendance-backlog'
import { useAcademicsI18n } from '../../lib/i18n'

/** Classrooms named per day before the rest are counted. */
export const BACKLOG_ROOMS_SHOWN = 8

export const attendanceBacklogKey = (schoolId: string) => ['academics', 'overview', 'attendance-backlog', schoolId] as const

export function AttendanceBacklog({ schoolId, enabled }: { schoolId: string; enabled: boolean }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const n = (v: number) => localDigits(formatNumber(v), i18n.language)
  const k = (key: string, o?: Record<string, unknown>) => t(`moduleOverview.band.backlog.${key}`, o)
  const { format } = useSchoolDate()
  const read = useQuery({
    queryKey: attendanceBacklogKey(schoolId),
    queryFn: ({ signal }) => getAttendanceBacklog(schoolId, signal),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  })
  const backlog = backlogOf(read.data, read.error)

  if (backlog.state === 'unavailable') {
    return (
      <OverviewPanel title={k('title')}>
        <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('unavailable')}</p>
      </OverviewPanel>
    )
  }
  if (backlog.state !== 'ready' || backlog.missing === 0) return null

  return (
    <OverviewPanel
      title={k('title')}
      note={k('note', { count: backlog.classrooms, n: n(backlog.classrooms), days: n(backlog.windowDays) })}
    >
      <ul aria-label={k('title')} className="m-0 flex list-none flex-col gap-3 p-0">
        {backlog.days.map((day) => {
          const extra = day.rooms.length - BACKLOG_ROOMS_SHOWN
          return (
            <li key={day.date} className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:gap-4">
              <span className="w-28 shrink-0 whitespace-nowrap text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">{format(day.date, 'monthDay')}</span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {day.rooms.slice(0, BACKLOG_ROOMS_SHOWN).map((room) => (
                  <Link
                    key={room.sectionId}
                    to="/classrooms/$sectionId"
                    params={{ sectionId: room.sectionId }}
                    search={{ tab: 'progress', mode: 'attendance', date: day.date } as never}
                    title={room.teacher ? k('teacher', { name: room.teacher }) : undefined}
                    className={cn('inline-flex min-h-11 items-center rounded-md text-phone-subhead font-medium text-[rgb(var(--tint))] no-underline hover:underline lg:min-h-0', focusRing)}
                  >
                    {room.name}
                  </Link>
                ))}
                {extra > 0 && <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{k('more', { count: extra, n: n(extra) })}</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </OverviewPanel>
  )
}
