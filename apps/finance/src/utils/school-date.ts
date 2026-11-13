/**
 * The school's calendar day, whatever the browser's time zone.
 *
 * A Kathmandu school's cashier on a laptop set to Chicago (or UTC) would
 * otherwise default dates, statement periods and ledger windows to a day
 * that is not the school's: in Nepal the UTC date is yesterday until 05:45.
 * Without a usable time zone, the browser's own day stands in.
 */
export function schoolIsoDate(timeZone: string | undefined, now: Date = new Date()): string {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(now)
      const part = (type: string) => parts.find((p) => p.type === type)?.value
      const year = part('year')
      const month = part('month')
      const day = part('day')
      if (year && month && day) return `${year}-${month}-${day}`
    } catch {
      // An unknown zone name falls through to the browser's day.
    }
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** A calendar day as a Date at that day's local midnight, for calendar math that uses local getters. */
export function localDateOf(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * A calendar day as the instant of its UTC midnight. An ISO due date parses
 * to UTC midnight too, so the whole days between them are calendar days,
 * whatever the browser's time zone.
 */
export function utcDayStart(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`)
}

/** An ISO calendar date moved by whole days, without any time-zone arithmetic. */
export function addIsoDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return t.toISOString().slice(0, 10)
}

/** A paid date after the school's today is refused: money cannot have arrived tomorrow. */
export function isFuturePaidDate(paidDate: string, schoolToday: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(paidDate) && paidDate > schoolToday
}
