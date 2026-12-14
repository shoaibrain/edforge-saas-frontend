import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { periodClockLabel, weekdayName } from '@edforge/date-utils'
import { WeekTimetable } from '@edforge/ui'
import type { PortalTimetableItem } from '../../hooks/usePortalTimetable'

const weekdayOfIso = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()

export function datedWeekFrom(
  items: readonly PortalTimetableItem[],
  weekDates: readonly string[],
  nonSchoolDates: readonly string[],
  language: string,
) {
  const days = weekDates
    .filter((d) => !nonSchoolDates.includes(d))
    .map((d) => ({ id: d, label: `${weekdayName(weekdayOfIso(d), language, 'short')} ${d.slice(8)}` }))
  const shown = new Set(days.map((d) => d.id))
  const kept = items.filter((i) => shown.has(i.date))
  const periods = new Map<string, { id: string; label: string; start: string; time?: string }>()
  for (const i of kept) {
    if (periods.has(i.classPeriodId)) continue
    periods.set(i.classPeriodId, {
      id: i.classPeriodId,
      label: i.periodName ?? String(i.order),
      start: i.startTime ?? '',
      time: i.startTime && i.endTime ? `${periodClockLabel(i.startTime, language)}–${periodClockLabel(i.endTime, language)}` : undefined,
    })
  }
  return {
    days,
    periods: [...periods.values()].sort((a, b) => a.start.localeCompare(b.start)).map(({ id, label, time }) => ({ id, label, time })),
    cells: kept.map((i) => ({ dayId: i.date, periodId: i.classPeriodId, title: i.courseName ?? i.sectionName, subtitle: i.room ?? undefined })),
  }
}

export function PortalDatedWeek({
  items,
  weekDates,
  nonSchoolDates,
}: {
  items: readonly PortalTimetableItem[]
  weekDates: readonly string[]
  nonSchoolDates: readonly string[]
}) {
  const { t, i18n } = useTranslation('portal')
  const week = useMemo(
    () => datedWeekFrom(items, weekDates, nonSchoolDates, i18n.language),
    [items, weekDates, nonSchoolDates, i18n.language],
  )
  return <WeekTimetable label={t('schedule.datedWeek')} {...week} />
}
