/**
 * The classroom stream's pure model (AC-08): who reads it, the class's day on
 * the bell, its register day by day, what is coming up, the events grouped by
 * day, and what the register already says (Progress). Every figure comes from
 * the reads the page makes; nothing here is guessed.
 */
import { addIsoDays } from '@edforge/date-utils'
import type { RecordPersona } from './school/studentRecord'

// ---------------------------------------------------------------------------
// The reader

export type StreamPersona = 'lead' | 'teacher' | 'counselor' | 'parent' | 'student'

const LEAD = new Set<RecordPersona>(['admin', 'principal', 'vice-principal'])

/**
 * Who is reading the class. Null for the roles that have no Classes (the
 * nurse, the accountant, the librarian), and for a reader with no role here
 * who may not view classes either.
 */
export function streamPersona(p: RecordPersona | null, seesClasses: boolean): StreamPersona | null {
  if (p === null) return seesClasses ? 'lead' : null
  if (LEAD.has(p)) return 'lead'
  if (p === 'teacher' || p === 'counselor' || p === 'parent' || p === 'student') return p
  return null
}

export const isFamily = (p: StreamPersona) => p === 'parent' || p === 'student'

// ---------------------------------------------------------------------------
// The register, day by day

interface RangeRecord {
  studentId: string
  studentName?: string
  status: string
  attendanceEventReason?: string
  excuseReason?: string
  notes?: string
  checkInTime?: string
  createdAt: string
  recordedContext?: { teacherOfRecordName?: string }
}

export interface RangeDay {
  date: string
  items: readonly RangeRecord[]
}

interface AwayStudent {
  studentId: string
  name: string
  reason: string | null
}

export interface DayRegister {
  date: string
  marked: number
  /** At school: present, late, remote, half day, left early. */
  present: number
  away: AwayStudent[]
  late: string[]
  /** When the first mark was saved. */
  at: string
  by: string | null
}

const AWAY = new Set(['absent', 'excused'])
const LATE = new Set(['late', 'tardy'])

/** One register per marked day, newest first. `names` fills a name a record does not carry. */
export function dayRegisters(days: readonly RangeDay[], names: ReadonlyMap<string, string>): DayRegister[] {
  return days
    .filter((d) => d.items.length > 0)
    .map((d) => {
      const away: AwayStudent[] = []
      const late: string[] = []
      for (const r of d.items) {
        if (AWAY.has(r.status)) away.push({ studentId: r.studentId, name: r.studentName?.trim() || names.get(r.studentId) || '', reason: (r.attendanceEventReason || r.excuseReason || r.notes)?.trim() || null })
        else if (LATE.has(r.status)) late.push(r.studentId)
      }
      const at = d.items.map((r) => r.createdAt).sort()[0]
      return {
        date: d.date.slice(0, 10),
        marked: new Set(d.items.map((r) => r.studentId)).size,
        present: d.items.length - away.length,
        away,
        late,
        at,
        by: d.items.find((r) => r.recordedContext?.teacherOfRecordName)?.recordedContext?.teacherOfRecordName ?? null,
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** The calendar-day spans one read may cover, oldest first, so a term is read in as few calls as the API allows. */
export function rangeChunks(from: string, to: string, maxDays: number): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = []
  for (let start = from; start <= to; start = addIsoDays(start, maxDays)) {
    const end = addIsoDays(start, maxDays - 1)
    out.push({ from: start, to: end < to ? end : to })
  }
  return out
}

// ---------------------------------------------------------------------------
// The bell: the class's day

export interface BellPeriod {
  periodId: string
  name: string
  start: string
  end: string
  academic: boolean
  sortOrder?: number
}

export interface ClassSubject {
  sectionId: string
  subject: string
  teacher: string | null
  meetings: ReadonlyArray<{ dayOfWeek: number; classPeriodId: string }>
}

interface DaySegment {
  period: BellPeriod
  /** The subject in this period; null for a break or a period the class has free. */
  subject: ClassSubject | null
  /** 0 to 1 of the period gone by. */
  done: number
  current: boolean
  /** Length in minutes, the segment's share of the bar. */
  minutes: number
}

export interface ClassDay {
  segments: DaySegment[]
  startMin: number
  endMin: number
  /** Where now sits on the bar, 0 to 1; null before the first bell and after the last. */
  now: number | null
  current: DaySegment | null
  next: DaySegment | null
}

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/**
 * The class's day on the bell: from its first period to its last, breaks
 * included, each period with the subject that meets in it. Null when nothing
 * meets on that day.
 */
export function classDay(periods: readonly BellPeriod[], subjects: readonly ClassSubject[], dayOfWeek: number, nowMin: number): ClassDay | null {
  const at = new Map<string, ClassSubject>()
  for (const s of subjects) for (const m of s.meetings) if (m.dayOfWeek === dayOfWeek) at.set(m.classPeriodId, s)
  if (!at.size) return null
  const sorted = [...periods].sort((a, b) => a.start.localeCompare(b.start) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  const met = sorted.filter((p) => at.has(p.periodId))
  const first = minutesOf(met[0].start)
  const last = minutesOf(met[met.length - 1].end)
  const inDay = sorted.filter((p) => minutesOf(p.start) >= first && minutesOf(p.end) <= last && (at.has(p.periodId) || !p.academic))
  const segments = inDay.map((p): DaySegment => {
    const s = minutesOf(p.start)
    const e = minutesOf(p.end)
    return { period: p, subject: at.get(p.periodId) ?? null, minutes: Math.max(1, e - s), done: nowMin >= e ? 1 : nowMin <= s ? 0 : (nowMin - s) / (e - s), current: nowMin >= s && nowMin < e }
  })
  const current = segments.find((s) => s.current) ?? null
  const next = segments.find((s) => s.subject && minutesOf(s.period.start) >= (current ? minutesOf(current.period.end) : nowMin)) ?? null
  return { segments, startMin: first, endMin: last, now: nowMin >= first && nowMin < last ? (nowMin - first) / (last - first) : null, current, next }
}

/** Each subject's periods on each school day (Sunday 0 to Saturday 6), and its week's total. */
export function weekCounts(subjects: readonly ClassSubject[]): { subject: ClassSubject; days: number[]; total: number }[] {
  return subjects
    .map((subject) => {
      const days = [0, 0, 0, 0, 0, 0, 0]
      for (const m of subject.meetings) if (m.dayOfWeek >= 0 && m.dayOfWeek <= 6) days[m.dayOfWeek] += 1
      return { subject, days, total: days.reduce((a, b) => a + b, 0) }
    })
    .filter((r) => r.total > 0)
}

// ---------------------------------------------------------------------------
// Coming up

type ComingKind = 'due' | 'exam' | 'holiday'

export interface ComingUp {
  date: string
  kind: ComingKind
  title: string
  /** The classwork item, the exam or the holiday's name. */
  ref: string
}

/** What is ahead from tomorrow on, soonest first: the first three, and the first closure after them for the "Also" line. */
export function comingUp(rows: readonly ComingUp[], today: string, horizonDays = 31): { shown: ComingUp[]; also: ComingUp | null } {
  const end = addIsoDays(today, horizonDays)
  const ahead = rows.filter((r) => r.date > today && r.date <= end).sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind))
  const shown = ahead.slice(0, 3)
  return { shown, also: ahead.slice(3).find((r) => r.kind === 'holiday') ?? null }
}

// ---------------------------------------------------------------------------
// The stream

export type StreamEvent<H, R, X> =
  | { kind: 'homework'; at: string; key: string; item: H }
  | { kind: 'attendance'; at: string; key: string; register: R }
  | { kind: 'routine'; at: string; key: string; exam: X }

/** Events by school day, newest day first and newest first within a day; only days on or after `from`. */
export function streamDays<E extends { at: string; key: string }>(events: readonly E[], dayOf: (at: string) => string, from: string): { date: string; events: E[] }[] {
  const by = new Map<string, E[]>()
  for (const e of events) {
    const d = dayOf(e.at)
    if (!d || d < from) continue
    by.set(d, [...(by.get(d) ?? []), e])
  }
  return [...by.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, list]) => ({ date, events: [...list].sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key)) }))
}

// ---------------------------------------------------------------------------
// Progress: what the register already says

interface DayRate {
  date: string
  /** At school ÷ marked, 0 to 100. */
  pct: number
}

export interface ClassProgress {
  /** At school ÷ marked over every marked day, 0 to 100; null with nothing marked. */
  rate: number | null
  days: DayRate[]
  /** Mean of the day rates by weekday (Sunday 0 to Saturday 6), only weekdays with a marked day. */
  weekdays: { day: number; pct: number }[]
  lowestWeekday: { day: number; pct: number } | null
  highestWeekday: { day: number; pct: number } | null
  lowestDay: DayRate | null
}

const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

export function classProgress(registers: readonly DayRegister[]): ClassProgress {
  const marked = registers.filter((r) => r.marked > 0)
  const days = marked.map((r) => ({ date: r.date, pct: Math.round((100 * r.present) / r.marked) })).sort((a, b) => a.date.localeCompare(b.date))
  const total = marked.reduce((a, r) => a + r.marked, 0)
  const present = marked.reduce((a, r) => a + r.present, 0)
  const byDay = new Map<number, number[]>()
  for (const d of days) byDay.set(weekdayOf(d.date), [...(byDay.get(weekdayOf(d.date)) ?? []), d.pct])
  const weekdays = [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([day, list]) => ({ day, pct: Math.round(list.reduce((a, b) => a + b, 0) / list.length) }))
  const pick = (cmp: (a: number, b: number) => boolean) => (weekdays.length > 1 ? weekdays.reduce((m, w) => (cmp(w.pct, m.pct) ? w : m)) : null)
  return {
    rate: total ? Math.round((100 * present) / total) : null,
    days,
    weekdays,
    lowestWeekday: pick((a, b) => a < b),
    highestWeekday: pick((a, b) => a > b),
    lowestDay: days.length ? days.reduce((m, d) => (d.pct < m.pct ? d : m)) : null,
  }
}

export interface LookStudent {
  studentId: string
  name: string
  kind: 'away' | 'late'
  count: number
  /** The weekday most of the absences fall on, when it holds at least half of them. */
  weekday: { day: number; count: number } | null
  /** The student's last school days, oldest first. */
  recent: ('present' | 'absent' | 'late')[]
}

const AWAY_LOOK = 4
const LATE_LOOK = 4

/** Students whose register asks for a look: away or late often over the range. The most first, at most `limit`. */
export function whoNeedsALook(registers: readonly RangeDay[], names: ReadonlyMap<string, string>, limit = 3, recentDays = 20): { students: LookStudent[]; of: number } {
  const days = [...registers].filter((d) => d.items.length).sort((a, b) => a.date.localeCompare(b.date))
  type Row = { name: string; away: string[]; late: string[]; marks: Map<string, 'present' | 'absent' | 'late'> }
  const per = new Map<string, Row>()
  for (const d of days) {
    for (const r of d.items) {
      const row: Row = per.get(r.studentId) ?? { name: r.studentName?.trim() || names.get(r.studentId) || '', away: [], late: [], marks: new Map() }
      const mark = AWAY.has(r.status) ? 'absent' : LATE.has(r.status) ? 'late' : 'present'
      if (mark === 'absent') row.away.push(d.date)
      if (mark === 'late') row.late.push(d.date)
      row.marks.set(d.date.slice(0, 10), mark)
      per.set(r.studentId, row)
    }
  }
  const last = days.slice(-recentDays).map((d) => d.date.slice(0, 10))
  const out: LookStudent[] = []
  for (const [studentId, r] of per) {
    const kind = r.away.length >= AWAY_LOOK ? 'away' : r.late.length >= LATE_LOOK ? 'late' : null
    if (!kind) continue
    const list = kind === 'away' ? r.away : r.late
    const counts = new Map<number, number>()
    for (const d of list) counts.set(weekdayOf(d), (counts.get(weekdayOf(d)) ?? 0) + 1)
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]
    out.push({
      studentId,
      name: r.name,
      kind,
      count: list.length,
      weekday: kind === 'away' && top && top[1] >= 2 && top[1] * 2 >= list.length ? { day: top[0], count: top[1] } : null,
      recent: last.map((d) => r.marks.get(d) ?? 'present'),
    })
  }
  out.sort((a, b) => (a.kind === b.kind ? b.count - a.count : a.kind === 'away' ? -1 : 1) || a.name.localeCompare(b.name))
  return { students: out.slice(0, limit), of: per.size }
}
