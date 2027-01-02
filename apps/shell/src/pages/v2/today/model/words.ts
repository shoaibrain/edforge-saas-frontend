/**
 * How the leader's Today says each thing (design 2.0.1 + Shell 23, today.js).
 * Pure English sentences with no counts the reads didn't give, so a figure
 * nobody could read is left out, never said as zero (one-count rule).
 */
import { getGradeLevelLabel } from '@aibrains/shared-types'
import { figureValue, type Figure } from '@edforge/api-client/hooks'

/** "Richard Brennan and Bella Rivera", "A, B and C". */
export function andList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** "9:30 AM" from "09:30". */
export function clock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ap}`
}

/** Said where a day's periods show without their times. */
export const TIMES_UNREAD = "Times are hidden until your school's settings load."

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** The lead sentence: "412 of 438 students are in". Null when either count is unknown. */
export function leadSentence(present: Figure, enrolled: Figure): string | null {
  const a = figureValue(present), b = figureValue(enrolled)
  if (a === undefined || b === undefined) return null
  return `${a.toLocaleString('en-US')} of ${b.toLocaleString('en-US')} students are in`
}

export interface FigureParts {
  value: string
  label: string
}

/** Enrolled students with no mark yet today: not in, absent or learning remotely. Unknown unless all were read. */
export function unmarkedStudents(enrolled: Figure, present: Figure, absent: Figure, remote: Figure): number | undefined {
  const all = figureValue(enrolled), a = figureValue(present), b = figureValue(absent), c = figureValue(remote)
  return all === undefined || a === undefined || b === undefined || c === undefined ? undefined : Math.max(all - a - b - c, 0)
}

/** The figure line: only the figures that were read, in the drawn order. */
export function leadFigures(f: { notMarked?: number; collectedWeek?: string | null; staffIn?: [Figure, Figure]; inSession?: Figure }): FigureParts[] {
  const out: FigureParts[] = []
  if (f.notMarked) out.push({ value: f.notMarked.toLocaleString('en-US'), label: 'not marked yet' })
  if (f.collectedWeek) out.push({ value: f.collectedWeek, label: 'collected this week' })
  if (f.staffIn) {
    const a = figureValue(f.staffIn[0]), b = figureValue(f.staffIn[1])
    if (a !== undefined && b !== undefined) out.push({ value: `${a} of ${b}`, label: 'staff in' })
  }
  const s = f.inSession ? figureValue(f.inSession) : undefined
  if (s !== undefined) out.push({ value: String(s), label: 'classes in session' })
  return out
}

export interface NotMarked {
  className: string
  teacher: string
  /** The class's grade, by its catalog code. */
  grade?: string
}

/** Up to this many classes are named with their teachers; more are counted (Shell 23). */
export const NAMED_CLASSES = 3

/** A finished period whose classes didn't take attendance. */
export function notMarkedWords(classes: readonly NotMarked[], period: string, endedAt?: string) {
  const names = classes.map((c) => c.className)
  const teachers = classes.map((c) => c.teacher)
  const ended = `${period} ${endedAt ? `ended at ${clock(endedAt)}` : 'has ended'}.`
  if (names.length > NAMED_CLASSES) {
    const most = classes.find((c) => c.grade && classes.filter((o) => o.grade === c.grade).length * 2 > classes.length)?.grade
    return {
      title: `${names.length} classes didn’t take attendance`,
      sub: `${most ? `Most are in ${getGradeLevelLabel(most)}. ` : ''}${ended}`,
      action: `See the ${names.length} classes`,
    }
  }
  return {
    title: `${andList(names)} didn’t take attendance`,
    sub: `${ended} ${teachers.length === 1 ? 'Its teacher is' : 'Their teachers are'} ${andList(teachers)}.`,
    action: names.length === 1 ? `See ${names[0]}` : `See the ${names.length} classes`,
  }
}

/** A finished period on a morning when no class at all has taken attendance. */
export function noneMarkedWords(count: number, period: string, endedAt?: string) {
  return {
    title: 'No class took attendance',
    sub: `${period} ${endedAt ? `ended at ${clock(endedAt)}` : 'has ended'}. Until a class does, no one shows as absent or late.`,
    action: `See the ${count} classes`,
  }
}

/** A class with nobody teaching it now. */
export function noTeacherWords(o: { className: string; subject: string; teacher: string; room?: string; waiting?: number; away?: 'absent' | 'on_leave' }) {
  return {
    title: `${o.className} has no teacher for ${o.subject}`,
    sub: [`${o.teacher} ${o.away === 'absent' ? 'is marked absent' : o.away === 'on_leave' ? 'is on leave' : 'isn’t in yet'}`, o.room, o.waiting != null ? `${o.waiting} children waiting` : null].filter(Boolean).join(' · '),
    action: 'Find a cover',
  }
}

/** A leader's own class on the day: the room and size, or what was marked. */
export function ownClassWords(o: { className: string; subject: string | null; room: string | null; students?: number; taken?: { inCount: number; of: number } }) {
  const size = o.students != null ? `${o.students} ${o.students === 1 ? 'student' : 'students'}` : null
  return {
    title: `Your class: ${[o.className, o.subject].filter(Boolean).join(', ')}`,
    sub: o.taken ? `Attendance taken · ${o.taken.inCount} of ${o.taken.of} in` : [o.room, size].filter(Boolean).join(' · '),
    action: 'Take attendance',
  }
}

/** A cover already arranged. */
export function coverWords(o: { coverer: string; className: string; subject: string; away: string; why: string; room: string }) {
  return { title: `${o.coverer} is covering ${o.className} ${o.subject}`, sub: `${o.away} ${o.why} · ${o.room}` }
}

/** Up to three people by name; four or more as the first two "and N more" (Shell 23 ruling). */
export function namesLine(names: readonly string[], count = names.length): string {
  if (count <= 3) return andList(names.slice(0, count))
  return `${names.slice(0, 2).join(', ')} and ${count - 2} more`
}

/** Staff leave waiting at home time. */
export function leaveWords(o: { names: readonly string[]; count: number; oldestDays?: number; onExamDays?: number }) {
  const parts = [namesLine(o.names, o.count)]
  if (o.count === 1) {
    if (o.oldestDays != null && o.oldestDays > 0) parts.push(`waited ${plural(o.oldestDays, 'day')}`)
    if (o.onExamDays) parts.push('it falls on exam days')
  } else {
    if (o.oldestDays != null && o.oldestDays > 0) parts.push(`oldest ${plural(o.oldestDays, 'day')}`)
    if (o.onExamDays) parts.push(`${o.onExamDays === 1 ? 'one falls' : `${numberWord(o.onExamDays)} fall`} on exam days`)
  }
  return {
    title: o.count === 1 ? 'Decide 1 staff leave request before staff go home' : `Decide ${o.count} staff leave requests before staff go home`,
    sub: parts.join(' · '),
    action: o.count === 1 ? 'Review the leave request' : `Review ${o.count} leave requests`,
  }
}

/** On a day with no school the waiting leave has no home time to be decided by. */
export function closedLeaveWords(o: { names: readonly string[]; forTomorrow: number }) {
  const count = o.names.length
  const tomorrow = count > 1 && o.forTomorrow ? ` · ${o.forTomorrow === 1 ? 'one is' : `${numberWord(o.forTomorrow)} are`} for tomorrow` : ''
  return {
    title: count === 1 ? '1 staff leave request is waiting' : `${count} staff leave requests are waiting`,
    sub: `${namesLine(o.names)}${tomorrow}`,
    action: count === 1 ? 'Review the leave request' : `Review ${count} leave requests`,
  }
}

/** Leave families asked for that wait for this person (pending/today/needs-you). */
export function studentLeaveWords(count: number) {
  return {
    title: count === 1 ? '1 student leave request' : `${count} student leave requests`,
    sub: 'Their homeroom teachers can decide them too.',
    action: 'Open student leave',
  }
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
function numberWord(n: number): string {
  return WORDS[n] ?? String(n)
}

/** The quiet line on a folded run of periods. */
export const QUIET_FOLD = 'Nothing out of the ordinary: every class has its teacher.'

/** The quiet lines a row says when the reads behind it found nothing (2.0.2 Today, empty). */
export const quietWords = {
  // Says only what was checked: the classes of that one period, and not when they were marked.
  marked: (period: string) => `Every ${period} class has taken attendance.`,
  registers: (period: string) => `Every register due in ${period} has been taken.`,
  taught: (classes: number) => `All ${classes} classes have their teacher.`,
  dismissal: 'Nothing is waiting for you before dismissal.',
}

/** A school day with no mark at all, rather than an empty lead. */
export function noneMarkedSentence(a: { in: Figure }, enrolled: Figure): string | null {
  const n = figureValue(enrolled)
  return a.in.state === 'not-taken' && n !== undefined && n > 0 ? 'No class has taken attendance yet' : null
}

/** "All 438 students are marked": once every enrolled student has a mark, in or absent. */
export function allMarkedSentence(a: { in: Figure; absent: Figure; notMarked: Figure }, enrolled: Figure): string | null {
  const n = figureValue(enrolled), marked = (figureValue(a.in) ?? Number.NaN) + (figureValue(a.absent) ?? Number.NaN)
  return figureValue(a.notMarked) === 0 && n !== undefined && n > 0 && marked === n ? `All ${n.toLocaleString('en-US')} students are marked` : null
}

export function busAideWords(o: { bus: string; provider?: string; coveredBy?: string }) {
  const off = o.provider ? `Its aide from ${o.provider} is off today` : 'Its aide is off today'
  return { title: `${o.bus} has no bus aide this afternoon`, sub: o.coveredBy ? `${off} · ${o.coveredBy} rode it this morning` : off }
}
