/**
 * Whether a classroom has taken attendance: anyone on it is marked. A page that says a teacher hasn't
 * taken it asks this, so a student added or removed after the save never reads as a class unmarked.
 */
export const registerTaken = (s: { isComplete?: boolean; recordedCount?: number }) => s.isComplete === true || (s.recordedCount ?? 0) > 0

/**
 * Whether a missing register can be called missing yet, on the school's own clock (`now`, "HH:mm"):
 * once the first period has ended, or with no periods set up, once the school day has started.
 * A school with neither has no time to hold anyone to, so nothing is claimed.
 */
export function attendanceDueNow(periods: readonly { endTime: string; isAcademic?: boolean }[], dayStart: string | undefined, now: string): boolean {
  const firstEnd = periods.filter((p) => p.isAcademic !== false).map((p) => p.endTime).sort()[0]
  const from = firstEnd ?? dayStart
  return !!from && from.slice(0, 5) <= now
}
