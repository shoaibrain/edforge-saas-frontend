/** The school week around today, Monday to Friday, or from Sunday where the school teaches then. */
export interface SchoolDay {
  date: string
  /** "Wednesday" */
  name: string
}

const at = (date: string) => new Date(`${date}T12:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)
const plus = (date: string, days: number) => iso(new Date(at(date).getTime() + days * 86_400_000))
export const weekdayName = (date: string) => at(date).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
/** "Feb 12" */
export const monthDay = (date: string) => at(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const shortDay = (date: string) => weekdayName(date).slice(0, 3)

/** Sunday to Saturday of the week to show: at a weekend with no school, the coming one. */
export function weekOf(today: string): string[] {
  const dow = at(today).getUTCDay()
  const sunday = plus(today, dow === 6 ? 1 : -dow)
  return Array.from({ length: 7 }, (_, i) => plus(sunday, i))
}

/** The days with tabs: the week less its non-school days, or Monday to Friday until that is known. */
export function schoolDays(week: readonly string[], closed: readonly string[] | null): SchoolDay[] {
  const open = closed ? week.filter((d) => !closed.includes(d)) : []
  return (open.length ? open : week.slice(1, 6)).map((date) => ({
    date,
    name: weekdayName(date),
  }))
}
