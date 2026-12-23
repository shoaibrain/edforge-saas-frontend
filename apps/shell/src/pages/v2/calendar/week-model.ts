/**
 * The Week's dates and words (CL-3, the approved week): the seven days from
 * the school's first weekday, narrow where school is out, and the date line
 * over them ("February 8 to 12, 2027 · Week 9 of winter term"). Dates are ISO
 * days at the school; the time zone and week start come from WorkspaceSettings.
 */
import type { BellWeekDay } from '@edforge/ui'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const parts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return { y: y!, m: m!, d: d! }
}
const dayOfWeek = (iso: string) => {
  const { y, m, d } = parts(iso)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export function addDays(iso: string, n: number): string {
  const { y, m, d } = parts(iso)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** The week holding `date`, from the school's first weekday (0 = Sunday). `schoolDays` are the weekdays school is open. */
export function weekOf(date: string, weekStartsOn: number, schoolDays: readonly number[]): BellWeekDay[] {
  const first = addDays(date, -((dayOfWeek(date) - weekStartsOn + 7) % 7))
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDays(first, i)
    const { m, d } = parts(iso)
    const wd = dayOfWeek(iso)
    const weekday = WEEKDAYS[wd]!
    return { date: iso, short: weekday.slice(0, 3), number: String(d), weekday, label: `${weekday}, ${MONTHS[m - 1]} ${d}`, ...(schoolDays.includes(wd) ? {} : { off: true }) }
  })
}

/** "February 8 to 12, 2027": the school days of the week, the year written once. */
export function weekLine(days: readonly BellWeekDay[]): string {
  const open = days.filter((d) => !d.off)
  const span = open.length ? open : days
  const a = parts(span[0]!.date)
  const b = parts(span[span.length - 1]!.date)
  if (a.y !== b.y) return `${MONTHS[a.m - 1]} ${a.d}, ${a.y} to ${MONTHS[b.m - 1]} ${b.d}, ${b.y}`
  if (a.m !== b.m) return `${MONTHS[a.m - 1]} ${a.d} to ${MONTHS[b.m - 1]} ${b.d}, ${b.y}`
  return `${MONTHS[a.m - 1]} ${a.d} to ${b.d}, ${b.y}`
}

/** "Week 9 of winter term". The school counts the term's weeks without its breaks, so the number comes with the term. */
export function termWeekLine(term: { name: string; week: number } | null | undefined): string | null {
  return term ? `Week ${term.week} of ${term.name.toLocaleLowerCase()}` : null
}

/** "10:15 AM". */
export function clockWords(minute: number): string {
  const h = Math.floor(minute / 60)
  const m = minute % 60
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

/** "Wednesday, February 10", or a run: "Wednesday, February 10 to Friday, February 12". */
export function dayWords(start: string, end?: string): string {
  const one = (iso: string) => {
    const { m, d } = parts(iso)
    return `${WEEKDAYS[dayOfWeek(iso)]}, ${MONTHS[m - 1]} ${d}`
  }
  return end && end !== start ? `${one(start)} to ${one(end)}` : one(start)
}
