/**
 * The day's own classes under Calendar → Day (#1245): the caller's meetings
 * that day from the timetable range read (scope `me`), on the shared
 * SchedulePreview, plus a link to the whole-school timetable for the day for
 * those who run scheduling. A caller with no classes sees only the link, or
 * nothing.
 */
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { SchedulePreview, type ScheduleItem } from '@edforge/ui'
import { useTimetableRange } from '../../hooks/useTimetableRange'
import { useSchedulingAccess } from '../../lib/scheduling/access'

export function DayClasses({ schoolId, day }: { schoolId: string; day: string }) {
  const { t, i18n } = useTranslation('calendar')
  const { format } = useSchoolDate()
  const access = useSchedulingAccess(schoolId)
  const range = useTimetableRange(schoolId, { from: day, to: day, scope: 'me' })
  const items: ScheduleItem[] = range.items
    .filter((m) => m.date === day)
    .map((m) => ({
      id: `${m.sectionId}:${m.classPeriodId}`,
      date: day,
      start: m.startTime ? localDigits(m.startTime, i18n.language) : undefined,
      end: m.endTime ? localDigits(m.endTime, i18n.language) : undefined,
      title: [m.courseName, m.sectionName].filter(Boolean).join(' · '),
      detail: [m.periodName, m.room].filter(Boolean).join(' · ') || undefined,
      tone: 'timetable',
    }))
  if (items.length === 0 && !access.isLeader) return null
  return (
    <section aria-label={t('day.classes')} className="flex flex-col gap-3 px-5 pb-6 phone:px-0">
      {items.length > 0 && <SchedulePreview label={t('day.classes')} items={items} days={[{ date: day, label: format(day, 'weekday') }]} />}
      {access.isLeader && (
        <Link
          to={'/academics/setup/timetable' as never}
          search={{ date: day } as never}
          className="inline-flex min-h-11 items-center font-semibold text-[rgb(var(--tint))] no-underline"
        >
          {t('day.schoolTimetable')} →
        </Link>
      )}
    </section>
  )
}
