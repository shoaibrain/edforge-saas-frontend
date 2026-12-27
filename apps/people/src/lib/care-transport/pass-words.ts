/** When someone out on a pass is due back, in the school's time. */

const dayOf = (at: Date, timeZone?: string) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(at)

export const isOverdue = (until: string, now: number): boolean => Date.parse(until) < now

/** "5 PM", or "5:30 PM" off the hour. */
export function clockLabel(until: string, language: string, timeZone?: string): string {
  const at = new Date(until)
  const minutes = new Intl.DateTimeFormat('en-US', { minute: 'numeric', timeZone }).format(at)
  // "4 PM" never breaks across two lines.
  return new Intl.DateTimeFormat(language, { hour: 'numeric', ...(minutes !== '0' && { minute: '2-digit' }), timeZone }).format(at).replace(/\s(?=[AP]M\b)/, '\u00a0')
}

/** Nothing for today, "tomorrow", else the weekday. `today` is the school's date (YYYY-MM-DD). */
export function dayLabel(until: string, today: string, language: string, timeZone: string | undefined, tomorrow: string): string {
  const at = new Date(until)
  const day = dayOf(at, timeZone)
  if (day === today) return ''
  const next = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  return day === next ? tomorrow : new Intl.DateTimeFormat(language, { weekday: 'short', timeZone }).format(at)
}

/** The line under the sheet's title. When it was opened is drawn by the design and read by no route yet. */
export const sheetLine = (residence: string, day: string, opened?: string): string => [residence, day, opened].filter(Boolean).join(' · ')
