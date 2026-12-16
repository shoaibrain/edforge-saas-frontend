/**
 * Instalment plans (edforge#1875): an even split of what a family owes into dated parts.
 * The server decides what is allowed; these limits only keep the form from offering what it will refuse.
 * Dates are Gregorian school days (YYYY-MM-DD).
 */
export const PLAN_MIN_PARTS = 2
export const PLAN_MAX_PARTS = 12
export const PLAN_MAX_DAYS = 180

const paisa = (n: number) => Math.round(n * 100)

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** `count` parts of `total` in whole paisa, the last taking the rounding, `everyDays` apart from `firstDate`. Empty when it cannot be split. */
export function evenParts(total: number, count: number, firstDate: string, everyDays: number): Array<{ dueDate: string; amount: number }> {
  if (!Number.isInteger(count) || count < PLAN_MIN_PARTS || count > PLAN_MAX_PARTS) return []
  if (!Number.isInteger(everyDays) || everyDays < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(firstDate)) return []
  const whole = paisa(total)
  if (!(whole >= count)) return []
  const base = Math.floor(whole / count)
  return Array.from({ length: count }, (_, k) => ({
    dueDate: addDaysIso(firstDate, k * everyDays),
    amount: (k === count - 1 ? whole - base * (count - 1) : base) / 100,
  }))
}

/** Whether the whole plan sits inside today..180 days; the last date decides. */
export function planWithinWindow(parts: ReadonlyArray<{ dueDate: string }>, today: string): boolean {
  if (parts.length === 0) return false
  return parts[0].dueDate >= today && parts[parts.length - 1].dueDate <= addDaysIso(today, PLAN_MAX_DAYS)
}
