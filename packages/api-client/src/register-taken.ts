/**
 * Whether a classroom has taken attendance: anyone on it is marked. A page that says a teacher hasn't
 * taken it asks this, so a student added or removed after the save never reads as a class unmarked.
 */
export const registerTaken = (s: { isComplete?: boolean; recordedCount?: number }) => s.isComplete === true || (s.recordedCount ?? 0) > 0

/**
 * Whether a missing register can be called missing yet, on the school's own clock (`now`, "HH:mm"):
 * once the first class that meets today has ended, or with no class timed today, once the school day has
 * started. `meetings` is the day's own timetable, as Today reads it: the school's list of bell periods
 * also holds other bells' periods and ones no class meets in, and the earliest of those can end hours
 * before school. A school with neither has no time to hold anyone to, so nothing is claimed.
 */
export function attendanceDueNow(meetings: readonly { endTime: string | null }[], dayStart: string | undefined, now: string): boolean {
  const firstEnd = meetings.flatMap((m) => m.endTime ?? []).sort()[0]
  const from = firstEnd ?? dayStart
  return !!from && from.slice(0, 5) <= now
}
