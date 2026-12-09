/**
 * A teacher's day on the phone's Today (#756 §6.1, board T3): the classes in
 * timetable order with the breaks and free periods between them, which one is
 * up next, and the next free period. Pure, from reads Today already makes:
 * the school's class periods and the teacher's sections with their weekly
 * meetings, and today's attendance per classroom.
 */

/** A class period as the school's bell schedule lists it. */
export interface DayPeriod {
  periodId: string
  classPeriodName: string
  /** "HH:MM", 24-hour. */
  startTime: string
  endTime: string
  periodType: string
  sortOrder?: number
}

/** One of the teacher's classrooms. */
export interface DaySection {
  sectionId: string
  name: string
  subject: string | null
  room: string | null
  /** Weekly meetings, 0 = Sunday; an empty list means `classPeriodId` every day. */
  meetings?: ReadonlyArray<{ dayOfWeek: number; classPeriodId: string }>
  classPeriodId?: string
}

/** Today's roll for a classroom expected to take attendance; absent when it is not. */
export type RollState = 'taken' | 'partial' | 'pending'

export type DayRow =
  | {
      kind: 'class'
      key: string
      start: string
      end: string
      sectionId: string
      name: string
      subject: string | null
      room: string | null
      /** The period is over. */
      done: boolean
      roll: RollState | undefined
      /** "Taken", "Next" or "Not taken" beside the class. */
      pill: 'taken' | 'next' | 'notTaken' | null
    }
  | { kind: 'break' | 'free'; key: string; start: string; end: string; name: string; done: boolean }

export interface TeacherDay {
  rows: DayRow[]
  /** The teacher's classes today. */
  classes: number
  /** The class on now or next; when every period is over, the first class still to mark. */
  next: Extract<DayRow, { kind: 'class' }> | null
  /** When the next free period starts, "HH:MM"; null when none is left. */
  nextFree: string | null
  /** When the last class ends, "HH:MM". */
  lastEnd: string | null
}

const BREAKS = new Set(['lunch', 'recess', 'assembly'])
const FREE = new Set(['instructional', 'study_hall'])

/** Minutes since midnight of "HH:MM" (seconds ignored); NaN when unreadable. */
export function minutesOf(time: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(time)
  return m ? Number(m[1]) * 60 + Number(m[2]) : Number.NaN
}

/** "13:15" → "1:15": the 12-hour clock without the day half, as the boards' time column. */
export function shortClock(time: string): string {
  const total = minutesOf(time)
  if (Number.isNaN(total)) return time
  const h = Math.floor(total / 60) % 12 || 12
  return `${h}:${String(total % 60).padStart(2, '0')}`
}

/** The time of an instant in a time zone, "HH:MM" on the 24-hour clock. */
export function clockIn(timeZone: string | null | undefined, at: Date = new Date()): string {
  const options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: timeZone ?? undefined }).formatToParts(at)
  } catch {
    parts = new Intl.DateTimeFormat('en-GB', options).formatToParts(at)
  }
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return `${part('hour')}:${part('minute')}`
}

/** The weekday of a school day "YYYY-MM-DD", 0 = Sunday, as section meetings count them. */
export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay()
}

/** The periods a section meets in today. */
function periodsToday(section: DaySection, weekday: number): string[] {
  const meetings = section.meetings ?? []
  if (meetings.length > 0) return meetings.filter((m) => m.dayOfWeek === weekday).map((m) => m.classPeriodId)
  return section.classPeriodId ? [section.classPeriodId] : []
}

/** Whether the timetable can say anything: periods exist and some section names its period. */
export function timetableKnown(periods: readonly DayPeriod[], sections: readonly DaySection[]): boolean {
  return periods.length > 0 && sections.some((s) => (s.meetings?.length ?? 0) > 0 || !!s.classPeriodId)
}

/**
 * The teacher's day, or null when the timetable is not known (no periods, or
 * no section names its period). `now` is "HH:MM" in the school's zone.
 */
export function teacherDay(input: {
  periods: readonly DayPeriod[]
  sections: readonly DaySection[]
  weekday: number
  now: string
  roll: ReadonlyMap<string, RollState>
}): TeacherDay | null {
  const { periods, sections, weekday, roll } = input
  if (!timetableKnown(periods, sections)) return null
  const now = minutesOf(input.now)
  const byId = new Map(periods.map((p) => [p.periodId, p]))
  const order = (a: { start: string }, b: { start: string }) => minutesOf(a.start) - minutesOf(b.start)

  type ClassRow = Extract<DayRow, { kind: 'class' }>
  const classes: ClassRow[] = sections
    .flatMap((s) =>
      periodsToday(s, weekday).flatMap((id) => {
        const p = byId.get(id)
        if (!p) return []
        return [{
          kind: 'class' as const,
          key: `${s.sectionId}:${p.periodId}`,
          start: p.startTime,
          end: p.endTime,
          sectionId: s.sectionId,
          name: s.name,
          subject: s.subject,
          room: s.room,
          done: minutesOf(p.endTime) <= now,
          roll: roll.get(s.sectionId),
          pill: null,
        }]
      }),
    )
    .sort(order)
  if (classes.length === 0) return { rows: [], classes: 0, next: null, nextFree: null, lastEnd: null }

  const first = minutesOf(classes[0].start)
  const last = Math.max(...classes.map((c) => minutesOf(c.end)))
  const taught = new Set(sections.flatMap((s) => periodsToday(s, weekday)))
  const between: DayRow[] = periods
    .filter((p) => !taught.has(p.periodId) && minutesOf(p.startTime) >= first && minutesOf(p.endTime) <= last)
    .flatMap((p): DayRow[] => {
      const kind = BREAKS.has(p.periodType) ? 'break' : FREE.has(p.periodType) ? 'free' : null
      if (!kind) return []
      return [{ kind, key: p.periodId, start: p.startTime, end: p.endTime, name: p.classPeriodName, done: minutesOf(p.endTime) <= now }]
    })

  const toTake = (c: ClassRow) => c.roll !== undefined && c.roll !== 'taken'
  const next = classes.find((c) => !c.done) ?? classes.find(toTake) ?? null
  for (const c of classes) {
    c.pill = c.roll === 'taken' ? 'taken' : c === next ? 'next' : c.done && toTake(c) ? 'notTaken' : null
  }
  const rows = [...classes, ...between].sort(order)
  const free = between.find((r) => r.kind === 'free' && minutesOf(r.start) >= now)
  return {
    rows,
    classes: classes.length,
    next,
    nextFree: free ? free.start : null,
    lastEnd: classes.reduce((end, c) => (minutesOf(c.end) > minutesOf(end) ? c.end : end), classes[0].end),
  }
}

/** One period of the dated timetable (#1628 R4B-11), as the day needs it. */
export interface DatedPeriod {
  classPeriodId: string
  sectionId: string
  periodName: string | null
  startTime: string | null
  endTime: string | null
  cover: { substituteName?: string } | null
}

/**
 * The bell schedule with the date's own times: a period the dated timetable
 * timed keeps those times (a half day, an exam day), and a timed period the
 * weekly schedule does not list is added as a class period. A period the
 * timetable could not time keeps the weekly times.
 */
export function withDatedTimes(periods: readonly DayPeriod[], dated: readonly DatedPeriod[]): DayPeriod[] {
  const timed = new Map(dated.filter((d) => d.startTime && d.endTime).map((d) => [d.classPeriodId, d]))
  const out = periods.map((p) => {
    const d = timed.get(p.periodId)
    return d ? { ...p, startTime: d.startTime!, endTime: d.endTime! } : p
  })
  const listed = new Set(periods.map((p) => p.periodId))
  for (const d of timed.values()) {
    if (!listed.has(d.classPeriodId)) out.push({ periodId: d.classPeriodId, classPeriodName: d.periodName ?? '', startTime: d.startTime!, endTime: d.endTime!, periodType: 'instructional' })
  }
  return out
}

/** Who covers a class today: the substitute's name, '' when unnamed, null when no cover is known. */
export function coverOf(dated: readonly DatedPeriod[], sectionId: string, periodId: string): string | null {
  const p = dated.find((d) => d.sectionId === sectionId && d.classPeriodId === periodId)
  return p?.cover ? (p.cover.substituteName ?? '') : null
}
