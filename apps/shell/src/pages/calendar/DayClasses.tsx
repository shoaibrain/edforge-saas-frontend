/**
 * The day's own classes under Calendar → Day (#1245): the caller's periods
 * that day, on the same read as their Today, plus a link to the whole-school
 * timetable for the day for those who run scheduling. A caller with no classes
 * sees only the link, or nothing.
 */
import { Link } from '@tanstack/react-router'
import { useTimetable } from '@edforge/api-client/hooks'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { SchedulePreview, type ScheduleItem } from '@edforge/ui'
import { useSchedulingAccess } from '../../lib/scheduling/access'

/** `none` is true once nothing says the caller teaches that day, so the page may call the day empty. */
export function useDayClasses(schoolId: string, day: string) {
  const read = useTimetable(schoolId, { mine: true }, day)
  const periods = read.data?.periods ?? []
  const unknown = !!schoolId && (read.state === 'loading' || read.state === 'failed')
  return { periods, failed: read.state === 'failed', retry: read.refetch, none: !unknown && periods.length === 0 }
}

export function DayClasses({ schoolId, day, own }: { schoolId: string; day: string; own: ReturnType<typeof useDayClasses> }) {
  const { t, i18n } = useTranslation('calendar')
  const { format } = useSchoolDate()
  const access = useSchedulingAccess(schoolId)
  const items: ScheduleItem[] = own.periods.map((m) => ({
      id: `${m.sectionId}:${m.classPeriodId}`,
      date: day,
      start: m.startTime ? localDigits(m.startTime, i18n.language) : undefined,
      end: m.endTime ? localDigits(m.endTime, i18n.language) : undefined,
      title: [m.courseName, m.sectionName].filter(Boolean).join(' · '),
      detail: [m.periodName, m.room].filter(Boolean).join(' · ') || undefined,
      tone: 'timetable',
  }))
  if (items.length === 0 && !own.failed && !access.isLeader) return null
  return (
    <section aria-label={t('day.classes')} className="flex flex-col gap-3 px-5 pb-6 phone:px-0">
      {items.length > 0 && <SchedulePreview label={t('day.classes')} items={items} days={[{ date: day, label: format(day, 'weekday') }]} />}
      {own.failed && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-x-3 text-base text-[rgb(var(--state-danger-fg))]">
          <span>{t('day.classesFailed')}</span>
          <button type="button" onClick={own.retry} className="min-h-11 rounded-lg px-2 font-semibold">
            {t('error.retry')}
          </button>
        </div>
      )}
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
