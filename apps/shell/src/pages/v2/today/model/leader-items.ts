/**
 * What needs someone on a leader's Today, from the school's own records:
 * classes that didn't take attendance after their first period, a class whose
 * teacher isn't in, covers already arranged, and staff leave to decide before
 * home time. Pure, so the hour each item hangs on is tested without a server.
 * An item is said only when every fact in its words is known; otherwise it
 * stays off the page (stop rule), never a guess.
 */
import { minutesOf } from '../../../../lib/teacher-day'
import type { LeaderItem } from './leader-view'
import { busAideWords, coverWords, closedLeaveWords, leaveWords, noTeacherWords, noneMarkedWords, notMarkedWords, NAMED_CLASSES, ownClassWords, studentLeaveWords, type NotMarked } from './words'

export interface DayClassPeriod {
  classPeriodId: string
  periodName: string | null
  startTime: string | null
  endTime: string | null
  sectionId: string
  sectionName: string
  courseName: string | null
  room: string | null
  staff: ReadonlyArray<{ staffId: string; name?: string; role: 'primary' | 'co' | 'staff' }>
  cover: { substituteStaffId: string; substituteName?: string; leaveId?: string; absentStaffId?: string } | null
}

export interface ClassToday {
  sectionId: string
  sectionName?: string
  primaryTeacherName?: string
  gradeLevel?: string
  studentCount: number
  attendance: { state: 'not_started' | 'in_progress' | 'complete' | 'empty'; recordedCount?: number; byStatus?: object }
}

export interface StaffMark {
  staffId: string
  status: 'present' | 'late' | 'half_day' | 'absent' | 'on_leave'
}

export interface LeaveToday {
  leaveId: string
  staffId: string
  staffName: string
  leaveType: string
  endDate: string
  status: string
  /** "YYYY-MM-DD" the request came in. */
  requestedOn?: string
}

/** Where each action opens (places/links.json). */
const LEADER_LINKS = {
  notMarked: 'classes/list#not-marked',
  findCover: 'timetable/cover',
  takeAttendance: 'take-attendance/roll#period',
  leave: 'leave/leave',
} as const

const time = (t: string | null) => (t ? minutesOf(t) : Number.NaN)

/** Each class's first period today. */
function firstPeriods(periods: readonly DayClassPeriod[]): Map<string, DayClassPeriod> {
  const first = new Map<string, DayClassPeriod>()
  for (const p of periods) {
    const had = first.get(p.sectionId)
    if (!Number.isNaN(time(p.startTime)) && (!had || time(p.startTime) < time(had.startTime))) first.set(p.sectionId, p)
  }
  return first
}

/** Classes whose first period has ended without attendance, one item per period they share. */
const surname = (name: string) => name.trim().split(/\s+/).pop() ?? name

export function notMarkedItems(periods: readonly DayClassPeriod[], classes: readonly ClassToday[], now: string, timeless = false, noneMarked = false): LeaderItem[] {
  const at = minutesOf(now)
  const first = firstPeriods(periods)
  const byPeriod = new Map<string, { period: DayClassPeriod; classes: NotMarked[] }>()
  for (const c of classes) {
    // Part marked is taken: no teacher who has saved is named.
    if (c.attendance.state !== 'not_started') continue
    const p = first.get(c.sectionId)
    if (!p || !p.periodName || !p.endTime || !(time(p.endTime) <= at)) continue
    const group = byPeriod.get(p.classPeriodId) ?? { period: p, classes: [] }
    group.classes.push({ className: c.sectionName ?? p.sectionName, teacher: c.primaryTeacherName ?? '', grade: c.gradeLevel })
    byPeriod.set(p.classPeriodId, group)
  }
  // The longest unmarked first: the period that started earliest, then the teacher's surname.
  const groups = [...byPeriod.values()].sort((a, b) => time(a.period.startTime) - time(b.period.startTime))
  // With nothing marked anywhere, one line says so: naming every class and teacher would say nothing more.
  const totalMissed = groups.reduce((n, g) => n + g.classes.length, 0)
  return (noneMarked && totalMissed > 1 ? groups.slice(0, 1) : groups).flatMap(({ period, classes: all }) => {
    // Named one by one, a class needs its teacher's name; counted, it doesn't.
    const list = noneMarked && totalMissed > 1 ? all : all.length > NAMED_CLASSES ? all : all.filter((c) => c.teacher)
    if (!list.length) return []
    const w = noneMarked && totalMissed > 1
      ? noneMarkedWords(totalMissed, period.periodName!, timeless ? undefined : period.endTime!)
      : notMarkedWords([...list].sort((a, b) => surname(a.teacher).localeCompare(surname(b.teacher))), period.periodName!, timeless ? undefined : period.endTime!)
    return {
      key: `not-marked-${period.classPeriodId}`,
      periodId: period.classPeriodId,
      tone: 'warning',
      title: w.title,
      sub: w.sub,
      action: { label: w.action, look: 'tonal', to: LEADER_LINKS.notMarked },
    }
  })
}

/**
 * A class with nobody to teach it. A teacher marked away, or on approved leave,
 * is said at their running or next uncovered class. A teacher with no mark is
 * said only for a class running now, and only once the office has marked anyone
 * today: before that, nobody is known to be missing.
 */
export function noTeacherItems(periods: readonly DayClassPeriod[], marks: readonly StaffMark[], classes: readonly ClassToday[], now: string, onLeave: ReadonlySet<string> = new Set()): LeaderItem[] {
  const at = minutesOf(now)
  const status = new Map(marks.map((m) => [m.staffId, m.status]))
  const size = new Map(classes.map((c) => [c.sectionId, c.studentCount]))
  const open = periods.filter((p) => time(p.endTime) > at && !p.cover).sort((a, b) => time(a.startTime) - time(b.startTime))
  const said = new Set<string>()
  const out: LeaderItem[] = []
  for (const p of open) {
    const teacher = p.staff.find((s) => s.role === 'primary')
    if (!teacher?.name || !p.courseName) continue
    const mark = status.get(teacher.staffId)
    const away = mark === 'absent' || mark === 'on_leave' ? mark : !mark && onLeave.has(teacher.staffId) ? 'on_leave' : undefined
    const live = time(p.startTime) <= at
    if (away ? said.has(teacher.staffId) : !!mark || !live || marks.length === 0) continue
    if (away) said.add(teacher.staffId)
    const w = noTeacherWords({ className: p.sectionName, subject: p.courseName, teacher: teacher.name, room: p.room ?? undefined, waiting: live ? size.get(p.sectionId) : undefined, away })
    out.push({ key: `no-teacher-${p.sectionId}-${p.classPeriodId}`, periodId: p.classPeriodId, tone: 'warning', title: w.title, sub: w.sub, action: { label: w.action, look: 'filled', to: LEADER_LINKS.findCover } })
  }
  return out
}

/**
 * A principal or vice principal who also teaches: each of their periods on its
 * hour. Take attendance is on the running or next one still unmarked, and on any
 * that ended unmarked, which is said in the warning tone. A class that isn't
 * expected to take attendance has no button. The register is one for each class
 * and day, so a class that meets twice is asked for once.
 */
export function ownClassItems(periods: readonly DayClassPeriod[], classes: readonly ClassToday[], staffId: string, now: string, expected?: ReadonlyMap<string, boolean | undefined>): { items: LeaderItem[]; unmarked: Set<string> } {
  const at = minutesOf(now)
  const byId = new Map(classes.map((c) => [c.sectionId, c]))
  const mine = periods
    .filter((p) => (p.cover ? p.cover.substituteStaffId === staffId : p.staff.some((s) => s.staffId === staffId && s.role !== 'staff')) && !Number.isNaN(time(p.startTime)))
    .sort((a, b) => time(a.startTime) - time(b.startTime))
  const unmarked = new Set<string>()
  let asked = false
  const askedFor = new Set<string>()
  const items = mine.map((p): LeaderItem => {
    const c = byId.get(p.sectionId)
    const state = c?.attendance.state
    const due = !askedFor.has(p.sectionId) && expected?.get(p.sectionId) !== false && (state === 'not_started' || state === 'in_progress')
    const past = time(p.endTime) <= at
    const ask = due && (past || !asked)
    if (due && !past) asked = true
    if (ask) askedFor.add(p.sectionId)
    if (due && past) unmarked.add(p.sectionId)
    const by = c?.attendance.byStatus as Record<string, number | undefined> | undefined
    const taken = c && state === 'complete' ? { of: c.studentCount, inCount: (c.attendance.recordedCount ?? c.studentCount) - (by?.absent ?? 0) - (by?.excused ?? 0) } : undefined
    const w = ownClassWords({ className: p.sectionName, subject: p.courseName, room: p.room, students: c?.studentCount, taken })
    return {
      key: `own-${p.sectionId}-${p.classPeriodId}`,
      periodId: p.classPeriodId,
      tone: due && past ? 'warning' : undefined,
      title: w.title,
      sub: w.sub,
      action: ask ? { label: w.action, look: 'tonal', to: LEADER_LINKS.takeAttendance, params: { sectionId: p.sectionId } } : undefined,
    }
  })
  return { items, unmarked }
}

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Why the teacher is away, in the approved words. Only training is drawn (Ryan Doyle). */
function awayWhy(leave: LeaveToday, today: string): string | null {
  if (leave.leaveType !== 'professional_development') return null
  if (leave.endDate === today) return 'is at training today'
  const end = new Date(`${leave.endDate}T00:00:00Z`)
  const days = (end.getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86_400_000
  return days > 0 && days < 7 ? `is at training until ${WEEKDAY[end.getUTCDay()]}` : null
}

/** The server couldn't read the covers: said on the period that is on, or the next one, so it never looks like a clear day. */
export function coverUnreadItems(periods: readonly DayClassPeriod[], now: string): LeaderItem[] {
  const at = minutesOf(now)
  const p = [...periods].filter((x) => time(x.endTime) > at).sort((a, b) => time(a.startTime) - time(b.startTime))[0]
  return p ? [{ key: 'cover-unavailable', periodId: p.classPeriodId, tone: 'warning', title: 'Cover unavailable', sub: 'Who is covering couldn’t be read, so classes with no teacher aren’t listed.' }] : []
}

/** Covers already arranged, on the period they cover, until it ends. Said only when the absence's reason is one the design words. */
export function coverItems(periods: readonly DayClassPeriod[], leave: readonly LeaveToday[], today: string, now: string): LeaderItem[] {
  const byId = new Map(leave.map((l) => [l.leaveId, l]))
  const at = minutesOf(now)
  const out: LeaderItem[] = []
  for (const p of periods) {
    if (!(time(p.endTime) > at)) continue
    if (!p.cover?.substituteName || !p.cover.leaveId || !p.courseName || !p.room) continue
    const l = byId.get(p.cover.leaveId)
    const why = l && awayWhy(l, today)
    if (!l || !why) continue
    const w = coverWords({ coverer: p.cover.substituteName, className: p.sectionName, subject: p.courseName, away: l.staffName, why, room: p.room })
    out.push({ key: `cover-${p.sectionId}-${p.classPeriodId}`, periodId: p.classPeriodId, title: w.title, sub: w.sub })
  }
  return out
}

/** Staff leave waiting for a decision, hung on home time. */
export function leaveItem(waiting: readonly LeaveToday[], today: string, examDays: ReadonlySet<string> = new Set()): LeaderItem | null {
  const pending = waiting.filter((l) => l.status === 'pending')
  if (pending.length === 0) return null
  const day = (d: string) => new Date(`${d}T00:00:00Z`).getTime()
  const ages = pending.map((l) => l.requestedOn).filter((d): d is string => !!d).map((d) => Math.round((day(today) - day(d)) / 86_400_000))
  const onExam = examDays.size ? pending.filter((l) => [...examDays].some((d) => d >= today && d <= l.endDate && d >= (l.requestedOn ?? today))).length : 0
  const w = leaveWords({ names: pending.map((l) => l.staffName), count: pending.length, oldestDays: ages.length ? Math.max(...ages) : undefined, onExamDays: onExam || undefined })
  return { key: 'leave-waiting', atDismissal: true, title: w.title, sub: w.sub, action: { label: w.action, look: 'tonal', to: LEADER_LINKS.leave } }
}

export function closedLeaveNeed(waiting: readonly (LeaveToday & { startDate: string })[], today: string) {
  const pending = waiting.filter((l) => l.status === 'pending')
  if (pending.length === 0) return null
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const w = closedLeaveWords({ names: pending.map((l) => l.staffName), forTomorrow: pending.filter((l) => l.startDate.slice(0, 10) === tomorrow).length })
  return { key: 'leave-waiting', title: w.title, sub: w.sub, action: { label: w.action, look: 'tonal' as const, to: LEADER_LINKS.leave } }
}

/** Student leave waiting, under the staff's on home time. It is decided on the panel. */
export function studentLeaveItem(count: number): LeaderItem | null {
  if (!count) return null
  const w = studentLeaveWords(count)
  return { key: 'student-leave-waiting', atDismissal: true, asks: true, title: w.title, sub: w.sub, action: { label: w.action, look: 'tonal', to: 'approvals' } }
}

/** A bus going home with no aide, hung on home time. */
export function busAideItems(gaps: readonly { routeId: string; busLabel: string; provider?: string; coveredThisMorningBy?: string }[]): LeaderItem[] {
  return gaps.map((g) => ({ key: `bus-aide-${g.routeId}`, atDismissal: true, tone: 'warning', ...busAideWords({ bus: g.busLabel, provider: g.provider, coveredBy: g.coveredThisMorningBy }) }))
}
