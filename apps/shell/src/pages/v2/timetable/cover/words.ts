/**
 * Cover a class in words (design 2.0.4 academics-timetable-cover). A person is
 * named, never given a pronoun (RULINGS-build 01:57), and the reason for an
 * absence never shows, only that the class needs cover (D-19).
 */
import type { CoverFree, CoverFreeStaff } from '@edforge/api-client/hooks'

/** "10:15" -> "10:15 AM". */
export function clock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** "10:15 to 11:00 AM"; "11:30 AM to 12:15 PM" across noon. */
export function clockRange(start: string, end: string): string {
  const a = clock(start)
  const b = clock(end)
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)} to ${b}` : `${a} to ${b}`
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** "Grade 6 A" -> "6 A", for the short title on a phone. */
const shortClass = (sectionName: string) => sectionName.replace(/^Grade\s+/, '')

export const firstName = (name: string) => name.split(' ')[0]

export interface CoverHead {
  sectionName: string
  courseName: string | null
  periodName: string | null
  startTime: string | null
  endTime: string | null
  room: string | null
  studentCount: number | null
}

export function coverTitle(h: Pick<CoverHead, 'sectionName' | 'courseName'>, short = false): string {
  const cls = short ? shortClass(h.sectionName) : h.sectionName
  return `Cover ${[cls, h.courseName].filter(Boolean).join(' ')}`
}

/** "Period 2 · 10:15 to 11:00 AM · Room 107 · 17 students". */
export function coverSub(h: CoverHead): string {
  return [
    h.periodName,
    h.startTime && h.endTime ? clockRange(h.startTime, h.endTime) : null,
    h.room,
    h.studentCount != null ? `${h.studentCount} ${h.studentCount === 1 ? 'student' : 'students'}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Why the class waits, in facts the leader can act on: the teacher hasn't signed in
 * (only when the day's sign-in was read), where attendance stands, and the time left.
 */
export function coverLead(free: CoverFree, now: string): string {
  const p = free.period
  const out: string[] = []
  if (free.signIn === 'read' && p.teacherSignedIn === false && p.teacher?.name) out.push(`${p.teacher.name} hasn’t signed in today.`)
  if (p.attendanceTakenIn) out.push(`Attendance was taken in ${p.attendanceTakenIn}.`)
  if (p.startTime && p.endTime && minutes(now) >= minutes(p.startTime) && minutes(now) < minutes(p.endTime)) {
    const left = minutes(p.endTime) - minutes(now)
    out.push(`${left} ${left === 1 ? 'minute' : 'minutes'} of the period ${left === 1 ? 'is' : 'are'} left.`)
  }
  return out.join(' ')
}

/** A free teacher's line: how they know the class, how long they're free, and an ask waiting on them. */
export function freeLine(s: CoverFreeStaff, askedAt?: string): string {
  const knows = s.teaches ? (s.knows === 'section' ? `Teaches ${s.teaches} and knows the class` : `Teaches ${s.teaches}`) : s.subject ? `${s.subject} teacher` : null
  return [knows, s.freeUntil ? `Free until ${clock(s.freeUntil)}` : null, askedAt ? `Asked at ${askedAt}, no answer yet` : null].filter(Boolean).join(' · ')
}

export const FREE_TITLE = 'Free this period'
export const FREE_FOOT = 'Ordered by who knows the class. Teachers with a lesson this period are left out.'
export const noneFree = (periodName: string | null) => (periodName ? `No teacher is free in ${periodName}.` : 'No teacher is free this period.')
export const OFFLINE = 'No internet. Ask and assign send when you’re back.'
export const OFFLINE_ASSIGN = 'No internet. Assign sends when you’re back.'
export const LOAD_FAILED = 'Who is free this period couldn’t load'
export const DENY = { title: 'Covers are set by the school’s leaders', who: 'Ask your principal to find a cover.' }
export const NEXT_TITLE = 'What happens next'

export function coveredBanner(name: string, h: Pick<CoverHead, 'sectionName' | 'courseName' | 'endTime'>): string {
  const cls = [h.sectionName, h.courseName].filter(Boolean).join(' ')
  return h.endTime ? `${name} is covering ${cls} until ${clock(h.endTime)}.` : `${name} is covering ${cls}.`
}

/** What the covering teacher sees next. */
export function theirNext(name: string, h: Pick<CoverHead, 'sectionName' | 'courseName' | 'room'>): string {
  const cls = [h.sectionName, h.courseName].filter(Boolean).join(' ')
  return `${cls} is at the top of ${name}’s Today${h.room ? `, with ${h.room} and the class list` : ', with the class list'}. Attendance is taken again only if someone comes in late.`
}

/** What the leader's own Today shows next; the absence line only when the teacher hasn't signed in. */
export function yourNext(name: string, sectionName: string, absent?: string | null): string {
  const first = `${sectionName} shows as covered, by ${name}.`
  return absent ? `${first} ${absent}’s absence stays open until ${absent} or People records it.` : first
}

/** Cancelled, but the message didn't go: the leader has to tell them (drawn as state `untold`). */
export const untoldLine = (name: string) => `Cover canceled, but ${name} wasn’t told. Let ${firstName(name)} know yourself.`

/** Assigned, but the message didn't go: the leader has to tell them. */
export const unreachedLine = (name: string) => `${name} wasn’t told. Let ${firstName(name)} know yourself.`
export const NOT_FREE = (name: string) => `${firstName(name)} isn’t free this period any more.`
export const ASSIGN_OFF = 'Assigning cover isn’t turned on for this school.'
export const ASKED_JUST_NOW = 'They were asked a few minutes ago.'
