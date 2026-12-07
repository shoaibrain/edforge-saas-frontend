/**
 * School-day rules for the monthly attendance report: whether a day is a
 * school day (the calendar first, else the weekend).
 */
function weekday(day: string): number {
  return new Date(`${day.slice(0, 10)}T00:00:00Z`).getUTCDay()
}

export function isSchoolDay(day: string, calendar: ReadonlyMap<string, boolean>, weekend: readonly number[]): boolean {
  const known = calendar.get(day)
  return known ?? !weekend.includes(weekday(day))
}
