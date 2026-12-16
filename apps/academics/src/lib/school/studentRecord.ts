/**
 * The student record's glance (S8-10, #915): today first, then the term.
 * Pure helpers over reads the record already makes: the student's marked
 * days (GET /academics/attendance/student/:id, the window the trend chart
 * reads) and the profile's own classrooms.
 */

/** A run this long of days marked absent is flagged on the record. */
export const ABSENT_RUN_DAYS = 3

interface MarkedDay {
  date: string
  status: string
  sectionId?: string
}

/** One mark per day: the day's school mark wins over a period mark. */
export function marksByDay(records: readonly MarkedDay[]): Map<string, string> {
  const days = new Map<string, { status: string; school: boolean }>()
  for (const r of records) {
    const date = r.date.slice(0, 10)
    const school = !r.sectionId
    const had = days.get(date)
    if (!had || (school && !had.school)) days.set(date, { status: r.status, school })
  }
  return new Map([...days].map(([d, v]) => [d, v.status]))
}

/** Today's mark, or null when today is not marked (yet). */
export function todayMark(records: readonly MarkedDay[] | undefined, today: string): string | null {
  if (!records?.length) return null
  return marksByDay(records).get(today) ?? null
}

/**
 * The longest run of marked days in a row that were all absent. Days with
 * no mark (weekends, holidays) do not break a run: only a marked day that
 * was not an absence does.
 */
export function longestAbsentRun(records: readonly MarkedDay[] | undefined): number {
  if (!records?.length) return 0
  const days = [...marksByDay(records)].sort(([a], [b]) => a.localeCompare(b))
  let best = 0
  let run = 0
  for (const [, status] of days) {
    run = status === 'absent' ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

interface RecordClassroom {
  classroomId: string
  name: string
  subject?: string
  teacherName?: string
}

/**
 * The student's own classroom: the one without a subject, or the only one.
 * Subject classes alone name no classroom, so none is guessed.
 */
export function homeClassroom<C extends RecordClassroom>(classrooms: readonly C[] | undefined): C | null {
  const list = classrooms ?? []
  return list.find((c) => !c.subject) ?? (list.length === 1 ? list[0]! : null)
}

/** The tone a day's mark reads in. */
export function markTone(status: string): string {
  if (status === 'present' || status === 'remote') return 'text-[rgb(var(--state-success-fg))]'
  if (status === 'absent') return 'text-[rgb(var(--state-danger-fg))]'
  if (status === 'late' || status === 'tardy' || status === 'half_day' || status === 'early_departure') return 'text-[rgb(var(--state-warning-fg))]'
  return 'text-[rgb(var(--state-info-fg))]'
}

/** A guardian's relationship in words, or the stored value when it has none. */
export function relationshipLabel(r: string, t: (k: string) => string): string {
  const label = t(`school.students.relationship.${r}`)
  return label === `school.students.relationship.${r}` ? r : label
}
