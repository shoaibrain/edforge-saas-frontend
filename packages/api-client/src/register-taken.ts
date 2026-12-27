/**
 * Whether a classroom has taken attendance: anyone on it is marked. A page that says a teacher hasn't
 * taken it asks this, so a student added or removed after the save never reads as a class unmarked.
 */
export const registerTaken = (s: { isComplete?: boolean; recordedCount?: number }) => s.isComplete === true || (s.recordedCount ?? 0) > 0
