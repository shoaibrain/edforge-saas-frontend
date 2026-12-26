/**
 * The calendar's dates in words, counted the way the school counts them: its
 * own months and day numbers, over ISO days everywhere else in the page.
 */
import { addIsoDays, bsOf, getBsMonthNames } from '@edforge/date-utils'
import { type BellWeekDay, type MonthDate, type PhoneWeekDay, type ScheduleListProps } from '@edforge/ui'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export type CalendarSystem = 'gregorian' | 'bikram_sambat'

interface Parts {
  year: number
  month: number
  day: number
}

const gregorian = (iso: string): Parts => {
  const [year, month, day] = iso.split('-').map(Number)
  return { year: year!, month: month!, day: day! }
}

export const weekdayOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()
export const weekStartOf = (iso: string, weekStart: number) => addIsoDays(iso, -((weekdayOf(iso) - weekStart + 7) % 7))

export function createDates(system: CalendarSystem = 'gregorian') {
  const nepali = system === 'bikram_sambat'
  const names = nepali ? getBsMonthNames('en') : MONTHS
  const parts = (iso: string) => (nepali ? bsOf(iso) : null) ?? gregorian(iso)
  const month = (iso: string) => names[parts(iso).month - 1]!
  const on = (name: string, day: number | string) => (nepali ? `${day} ${name}` : `${name} ${day}`)
  const number = (iso: string) => String(parts(iso).day)
  const day = (iso: string) => on(month(iso), number(iso))
  const withYear = (text: string, year: number) => (nepali ? `${text} ${year}` : `${text}, ${year}`)
  const monthStart = (iso: string) => addIsoDays(iso, 1 - parts(iso).day)
  const nextMonth = (iso: string) => monthStart(addIsoDays(monthStart(iso), 32))
  return {
    month,
    number,
    /** "February 10". */
    day,
    /** "Feb 10". */
    shortDay: (iso: string) => (nepali ? day(iso) : on(month(iso).slice(0, 3), number(iso))),
    /** "February 2027". */
    monthYear: (iso: string) => `${month(iso)} ${parts(iso).year}`,
    year: (iso: string) => String(parts(iso).year),
    /** "Wednesday, February 10". */
    weekday: (iso: string) => `${WEEKDAYS[weekdayOf(iso)]}, ${day(iso)}`,
    /** "Wednesday, February 10, 2027", or a run of days. */
    full: (start: string, end?: string) => {
      const one = (iso: string) => `${WEEKDAYS[weekdayOf(iso)]}, ${day(iso)}`
      const last = end ?? start
      return withYear(last === start ? one(start) : `${one(start)} to ${one(last)}`, parts(last).year)
    },
    /** "February 8 to 12, 2027": the month and the year written once. */
    span: (start: string, end: string) => {
      const [a, b] = [parts(start), parts(end)]
      if (a.year !== b.year) return `${withYear(day(start), a.year)} to ${withYear(day(end), b.year)}`
      if (a.month !== b.month) return withYear(`${day(start)} to ${day(end)}`, b.year)
      return withYear(on(names[a.month - 1]!, a.day === b.day ? a.day : `${a.day} to ${b.day}`), b.year)
    },
    /** "2026–27", or one year when the school's year stays in it. */
    schoolYear: (start: string, end: string) => {
      const [a, b] = [parts(start).year, parts(end).year]
      return a === b ? String(a) : `${a}–${String(b).slice(-2)}`
    },
    monthStart,
    nextMonth,
    previousMonth: (iso: string) => monthStart(addIsoDays(monthStart(iso), -1)),
    /** The month's own days. */
    monthDays: (iso: string): MonthDate[] => {
      const days: MonthDate[] = []
      for (let date = monthStart(iso), end = nextMonth(iso); date < end; date = addIsoDays(date, 1)) days.push({ date, number: number(date) })
      return days
    },
    /** Whole weeks around the month. */
    monthWeeks: (iso: string, weekStart: number): MonthDate[] => {
      const [first, end] = [monthStart(iso), nextMonth(iso)]
      const days: MonthDate[] = []
      for (let date = weekStartOf(first, weekStart); date < end || days.length % 7 !== 0; date = addIsoDays(date, 1)) {
        days.push({ date, number: number(date), ...((date < first || date >= end) && { outside: true }) })
      }
      return days
    },
  }
}

/** A day as a list heads it. */
export type ListDay = ScheduleListProps['days'][number]

export type Dates = ReturnType<typeof createDates>

export function weekDays(dates: Dates, date: string, weekStart: number, weekend: readonly number[]): BellWeekDay[] {
  const first = weekStartOf(date, weekStart)
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addIsoDays(first, i)
    const weekday = WEEKDAYS[weekdayOf(iso)]!
    return { date: iso, short: weekday.slice(0, 3), number: dates.number(iso), weekday, label: dates.weekday(iso), ...(weekend.includes(weekdayOf(iso)) && { off: true }) }
  })
}

/** "February 8 to 12, 2027": the week's school days. */
export function weekLine(dates: Dates, days: readonly BellWeekDay[]): string {
  const open = days.filter((day) => !day.off)
  const run = open.length ? open : days
  return dates.span(run[0]!.date, run[run.length - 1]!.date)
}

export function dayName(iso: string, today: string): string {
  if (iso === today) return 'Today'
  return iso === addIsoDays(today, 1) ? 'Tomorrow' : WEEKDAYS[weekdayOf(iso)]!
}

interface ListOptions {
  today: string
  weekend: readonly number[]
  /** A family's list leaves the weekend out; the school's names its first day. */
  family: boolean
}

/** `from` to `to`, as a list heads them. */
export function listDays(dates: Dates, from: string, to: string, { today, weekend, family }: ListOptions): ListDay[] {
  const days: ListDay[] = []
  for (let date = from; date <= to; date = addIsoDays(date, 1)) {
    const weekday = weekdayOf(date)
    const off = weekend.includes(weekday)
    const second = off && weekend.includes((weekday + 6) % 7)
    days.push({ date, name: dayName(date, today), day: dates.day(date), label: dates.weekday(date), ...(off && !(family || second) && { closed: WEEKDAYS[weekday]! }), ...(off && (family || second) && { skip: true }) })
  }
  return days
}

export function phoneWeekDays(dates: Dates, week: readonly BellWeekDay[], options: ListOptions): PhoneWeekDay[] {
  const named = listDays(dates, week[0]!.date, week[6]!.date, options)
  return week.map((day, i) => ({ ...day, ...named[i]!, initial: day.weekday[0]! }))
}

export const weekOrder = (weekStart: number) => WEEKDAYS.map((_, i) => (weekStart + i) % 7)

/** "10:15 AM". */
export function clockWords(minute: number): string {
  const hour = Math.floor(minute / 60)
  return `${hour % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`
}
