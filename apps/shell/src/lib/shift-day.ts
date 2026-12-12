/**
 * A student's day from the server's shift profile (SET-B10, C1): the bell the
 * server resolved for the student's grade on the date, with the courses that
 * meet in each block. A classroom is placed by `classPeriodId`, never by a
 * period name, so a renamed period or a shifted block cannot put a course in
 * the wrong hour. Non-academic blocks (lunch, recess, assembly) are part of
 * the day; an academic block with no class is a free period.
 */

export interface ShiftPeriod {
  classPeriodId: string | null
  name: string
  startTime: string
  endTime: string
  isAcademic: boolean
  order: number
}

export interface ShiftSection {
  sectionId: string
  name: string
  courseName?: string | null
  courseCode?: string | null
  room?: string | null
  teacherName?: string | null
  /** Weekly meetings, 0 = Sunday; empty or absent means `classPeriodId` every day. */
  meetings?: ReadonlyArray<{ dayOfWeek: number; classPeriodId: string }>
  classPeriodId?: string | null
}

export type ShiftRowKind = 'class' | 'free' | 'break'
export type ShiftRowStatus = 'done' | 'now' | 'upcoming'

export interface ShiftDayRow {
  key: string
  start: string
  end: string
  name: string
  kind: ShiftRowKind
  status: ShiftRowStatus
  sectionId?: string
  courseName?: string | null
  courseCode?: string | null
  room?: string | null
  teacherName?: string | null
}

const minutesOf = (time: string) => {
  const [h, m] = time.slice(0, 5).split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function periodIdsOf(section: ShiftSection, weekday: number): Set<string> {
  const meetings = section.meetings ?? []
  if (meetings.length > 0) {
    return new Set(meetings.filter((m) => m.dayOfWeek === weekday).map((m) => m.classPeriodId))
  }
  return new Set(section.classPeriodId ? [section.classPeriodId] : [])
}

function statusOf(start: string, end: string, now: string): ShiftRowStatus {
  if (minutesOf(now) >= minutesOf(end)) return 'done'
  if (minutesOf(now) >= minutesOf(start)) return 'now'
  return 'upcoming'
}

export function shiftDay(input: {
  periods: readonly ShiftPeriod[]
  sections: readonly ShiftSection[]
  weekday: number
  now: string
}): ShiftDayRow[] {
  const { periods, sections, weekday, now } = input
  const periodIds = new Map(sections.map((s) => [s.sectionId, periodIdsOf(s, weekday)]))
  const ordered = [...periods].sort((a, b) => a.order - b.order || minutesOf(a.startTime) - minutesOf(b.startTime))

  return ordered.flatMap((period): ShiftDayRow[] => {
    const base = {
      start: period.startTime,
      end: period.endTime,
      status: statusOf(period.startTime, period.endTime, now),
    }
    const classes = period.classPeriodId
      ? sections.filter((s) => periodIds.get(s.sectionId)?.has(period.classPeriodId!))
      : []
    if (classes.length === 0) {
      return [{
        ...base,
        key: `period:${period.order}:${period.classPeriodId ?? period.name}`,
        name: period.name,
        kind: period.isAcademic ? 'free' : 'break',
      }]
    }
    return classes.map((s) => ({
      ...base,
      key: `${s.sectionId}:${period.classPeriodId}`,
      name: period.name,
      kind: 'class' as const,
      sectionId: s.sectionId,
      courseName: s.courseName,
      courseCode: s.courseCode,
      room: s.room,
      teacherName: s.teacherName,
    }))
  })
}

/** The next results date the server gives, and how many days away it is; none when every date has passed. */
export function nextReportCard(
  periods: ReadonlyArray<{ reportCardDate?: string }>,
  today: string,
): { date: string; days: number } | null {
  const start = Date.parse(`${today.slice(0, 10)}T00:00:00Z`)
  const upcoming = periods
    .flatMap((p) => (p.reportCardDate ? [p.reportCardDate.slice(0, 10)] : []))
    .map((date) => ({ date, days: Math.round((Date.parse(`${date}T00:00:00Z`) - start) / 86_400_000) }))
    .filter((d) => Number.isFinite(d.days) && d.days >= 0)
    .sort((a, b) => a.days - b.days)
  return upcoming[0] ?? null
}
