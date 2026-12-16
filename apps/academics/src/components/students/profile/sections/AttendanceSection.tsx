import { useMemo } from 'react'
import { CalendarCheck } from 'lucide-react'
import { EmptyState, SectionCard, TermCalendar, type TermDay } from '@edforge/ui'
import { useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { useActiveSchoolId } from '../../../../stores/app.store'
import { useSchoolDays } from '../../../../hooks/useSchoolDays'
import { DAY_IDS } from '../../../../lib/classroom-rules'
import { ATTENDANCE_TREND_DAYS, LOW_ATTENDANCE_THRESHOLD } from '../../../../lib/school/students'
import { ABSENT_RUN_DAYS, marksByDay } from '../../../../lib/school/studentRecord'
import { recentWeeks } from '../../../../lib/school/recentWeeks'
import type { AttendanceStatus } from '../../../../services/academics.service'
import type { RecordGlance } from '../useRecordGlance'

const WARN = 'text-[rgb(var(--state-warning-fg))]'
const DANGER = 'text-[rgb(var(--state-danger-fg))]'

export interface AttendanceSectionProps {
  glance: RecordGlance
  /** School weeks drawn, the current one last. */
  weeks?: number
}

/** One figure (the share of days present), one sentence (today, a run of absences), and the last weeks day by day. */
export function AttendanceSection({ glance, weeks: count = 5 }: AttendanceSectionProps) {
  const { t, i18n, formatNumber, attendanceStatusLabel } = useAcademicsI18n()
  const { today, format } = useSchoolDate()
  const schoolId = useActiveSchoolId() || ''
  const { days } = useSchoolDays(schoolId, glance.canViewAttendance)
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.page.attendance.${key}`, o)
  const { trend, mark, absentRun, marks, window } = glance

  const order = useMemo(() => days.map((d) => DAY_IDS.indexOf(d)), [days])
  const weeks = useMemo(() => (marks ? recentWeeks(marksByDay(marks), today, order, count) : []), [marks, today, order, count])
  if (!glance.canViewAttendance) return null

  const title = k('title')
  const hasAny = !!trend || (marks?.length ?? 0) > 0
  const rate = trend ? Math.min(100, Math.round(trend.rate)) : null
  const missed = weeks.flat().filter((d) => d.state === 'absent').length
  const cells: TermDay[][] = weeks.map((w) =>
    w.map((d) => {
      const state = d.status ? attendanceStatusLabel(d.status as AttendanceStatus) : k(d.state)
      return { date: d.date, state: d.state, isToday: d.date === today, label: k('day', { date: format(d.date, 'monthDay'), state }) }
    }),
  )

  return (
    <SectionCard role="region" aria-label={title} title={title}>
      {hasAny ? (
        <div className="space-y-4">
          <div>
            {rate !== null && (
              <p className={`text-3xl font-semibold tabular-nums ${rate < LOW_ATTENDANCE_THRESHOLD ? WARN : 'text-[rgb(var(--text-primary))]'}`}>
                {`${formatNumber(rate)}%`}
                <span className="ml-2 text-base font-normal text-[rgb(var(--text-secondary))]">
                  {window?.isTerm ? k('presentTerm') : k('presentDays', { days: formatNumber(ATTENDANCE_TREND_DAYS) })}
                </span>
              </p>
            )}
            <p className="mt-1 text-base text-[rgb(var(--text-secondary))]">
              {mark !== undefined && <span>{mark ? k('today', { mark: attendanceStatusLabel(mark as AttendanceStatus) }) : k('notToday')}</span>}
              {absentRun !== undefined && absentRun >= ABSENT_RUN_DAYS && (
                <span className={`ml-1 font-medium ${DANGER}`}>{k('run', { count: absentRun, value: formatNumber(absentRun) })}</span>
              )}
            </p>
          </div>
          <TermCalendar
            weeks={cells}
            dayLabels={order.map((d) => weekdayName(d, i18n.language, 'short'))}
            weekLabel={(i) => (cells[i]?.[0] ? format(cells[i]![0]!.date, 'monthDay') : '')}
            weekHeading={k('week')}
            legend={{ present: k('present'), late: k('late'), absent: k('absent'), upcoming: k('upcoming') }}
            summary={missed ? k('missed', { count: missed, value: formatNumber(missed), weeks: formatNumber(count) }) : k('missedNone', { weeks: formatNumber(count) })}
            todayLabel={(label) => k('todayDay', { label })}
          />
        </div>
      ) : (
        <EmptyState
          size="inline"
          icon={<CalendarCheck className="h-8 w-8 motion-safe:animate-pulse" aria-hidden="true" />}
          title={k('emptyTitle')}
          description={k('emptyBody')}
        />
      )}
    </SectionCard>
  )
}
