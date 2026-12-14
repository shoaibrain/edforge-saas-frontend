import { schoolToday } from '@edforge/date-utils'
import type { HeatmapDay, HeatmapStatus } from '@edforge/ui'
import { weekendDays } from './insights'

export interface HeatmapCalendarDate {
  date: string
  isHoliday: boolean
  isInstructionalDay?: boolean
}

export interface BuildHeatmapDaysOptions {
  today?: string
  timeZone?: string | null
  calendarSystem?: string | null
}

export function buildHeatmapDays(
  yearMonth: string,
  records?: Array<{ date: string; status: string }>,
  calendarDates?: Array<HeatmapCalendarDate>,
  options?: BuildHeatmapDaysOptions
): HeatmapDay[] {
  const [y, m] = yearMonth.split('-').map(Number)
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const today = options?.today ?? schoolToday(options?.timeZone)
  const offDays = weekendDays(options?.calendarSystem)

  const recordMap = new Map<string, string>()
  if (records) {
    for (const r of records) recordMap.set(r.date.slice(0, 10), r.status)
  }

  const calendarMap = new Map<string, HeatmapCalendarDate>()
  if (calendarDates) {
    for (const cd of calendarDates) {
      calendarMap.set(cd.date.slice(0, 10), cd)
    }
  }

  const days: HeatmapDay[] = []
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${yearMonth}-${String(d).padStart(2, '0')}`
    const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay()
    const calRow = calendarMap.get(dateStr)
    const isHoliday = calRow?.isHoliday === true
    const isWeekend = calRow?.isInstructionalDay != null
      ? !calRow.isInstructionalDay && !isHoliday
      : offDays.includes(dow)
    const isFuture = dateStr > today

    let status: HeatmapStatus = 'none'
    if (isFuture) status = 'future'
    else if (isHoliday) status = 'holiday'
    else if (isWeekend) status = 'weekend'
    else if (recordMap.has(dateStr)) status = recordMap.get(dateStr) as HeatmapStatus

    days.push({ date: dateStr, dayNumber: d, status, isToday: dateStr === today })
  }

  return days
}
