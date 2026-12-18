/**
 * One weekday of a timetable as ordered rows: numbered periods and the breaks
 * between them. Periods are named, not clock hours; a period set (Lower,
 * Upper, Fri) decides the times, so the day takes the sets its meetings use.
 */

export interface TimetableMeeting {
  /** 0 = Sunday … 6 = Saturday. */
  dayOfWeek: number
  classPeriodId: string
}

/** A section with its names resolved: what is taught, by whom, where. */
export interface TimetableSection {
  id: string
  subject: string
  teacher?: string
  room?: string
  meetings: readonly TimetableMeeting[]
}

/** A class period as the identity service returns it. */
export interface TimetablePeriod {
  periodId: string
  classPeriodName: string
  startTime: string
  endTime: string
  periodType?: string
  periodSet?: string
  sortOrder?: number
}

export interface PeriodRowBase {
  periodId: string
  name: string
  startTime: string
  endTime: string
  minutes: number
  periodSet?: string
}

export interface ClassPeriodRow extends PeriodRowBase {
  kind: 'period'
  /** 1-based, counting periods only. */
  number: number
  /** Sections meeting in this period; empty is a free period, more than one a clash. */
  sections: TimetableSection[]
}

export interface BreakRow extends PeriodRowBase {
  kind: 'break'
  periodType: string
}

export type PeriodRow = ClassPeriodRow | BreakRow

const BREAKS = new Set(['lunch', 'recess', 'passing'])

/** Minutes since midnight of "HH:mm" or "HH:mm:ss"; NaN when unreadable. */
export function minutesOf(time: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(time)
  return m ? Number(m[1]) * 60 + Number(m[2]) : Number.NaN
}

export interface PeriodDayOptions {
  /** Show this period set even when no section meets that day. */
  periodSet?: string
}

export function periodDay(
  sections: readonly TimetableSection[],
  periods: readonly TimetablePeriod[],
  weekday: number,
  options: PeriodDayOptions = {},
): PeriodRow[] {
  const byPeriod = new Map<string, TimetableSection[]>()
  for (const section of sections) {
    for (const meeting of section.meetings) {
      if (meeting.dayOfWeek !== weekday) continue
      const list = byPeriod.get(meeting.classPeriodId) ?? []
      if (!list.includes(section)) list.push(section)
      byPeriod.set(meeting.classPeriodId, list)
    }
  }
  const sets = new Set<string>()
  if (options.periodSet !== undefined) sets.add(options.periodSet)
  for (const p of periods) if (byPeriod.has(p.periodId)) sets.add(p.periodSet ?? '')
  if (sets.size === 0) return []

  const day = periods
    .filter((p) => sets.has(p.periodSet ?? '') || byPeriod.has(p.periodId))
    .sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0))

  let number = 0
  return day.map((p): PeriodRow => {
    const base: PeriodRowBase = {
      periodId: p.periodId,
      name: p.classPeriodName,
      startTime: p.startTime,
      endTime: p.endTime,
      minutes: minutesOf(p.endTime) - minutesOf(p.startTime),
      periodSet: p.periodSet,
    }
    if (p.periodType && BREAKS.has(p.periodType) && !byPeriod.has(p.periodId)) {
      return { ...base, kind: 'break', periodType: p.periodType }
    }
    number += 1
    return { ...base, kind: 'period', number, sections: byPeriod.get(p.periodId) ?? [] }
  })
}

/** A period's clock time as a school reads it: "10:00", "1:45" (12-hour, no AM/PM). */
export function periodClock(time: string): string {
  const total = minutesOf(time)
  if (Number.isNaN(total)) return time
  const h = Math.floor(total / 60) % 12 || 12
  return `${h}:${String(total % 60).padStart(2, '0')}`
}

const NE_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९']

/**
 * The part of the day a Nepali time leads with (W-7: "बिहान १०:४८", never "१०:४८ पूर्वाह्न"):
 * बिहान 4:00–11:59 AM, दिउँसो 12:00–4:59 PM, साँझ 5:00–7:59 PM, राति 8:00 PM–3:59 AM.
 */
export function nepaliDayPart(minuteOfDay: number): string {
  const hour = Math.floor((((minuteOfDay % 1440) + 1440) % 1440) / 60)
  if (hour >= 4 && hour < 12) return 'बिहान'
  if (hour >= 12 && hour < 17) return 'दिउँसो'
  if (hour >= 17 && hour < 20) return 'साँझ'
  return 'राति'
}

/** A minute of the day as a Nepali reads it: the day part, then the 12-hour clock in Devanagari ("दिउँसो १:४५"). */
export function nepaliClock(minuteOfDay: number): string {
  const minute = ((minuteOfDay % 1440) + 1440) % 1440
  const clock = `${Math.floor(minute / 60) % 12 || 12}:${String(minute % 60).padStart(2, '0')}`
  return `${nepaliDayPart(minute)} ${clock.replace(/\d/g, (d) => NE_DIGITS[Number(d)])}`
}

/** A period's clock time with its day half: "6:55 AM", "2:25 PM"; in Nepali the day part leads ("दिउँसो २:२५"). */
export function periodClockLabel(time: string, language?: string | null): string {
  const total = minutesOf(time)
  if (Number.isNaN(total)) return periodClock(time)
  if (/^ne(\b|[-_])/i.test(language ?? '')) return nepaliClock(total)
  return `${periodClock(time)} ${total < 12 * 60 ? 'AM' : 'PM'}`
}
