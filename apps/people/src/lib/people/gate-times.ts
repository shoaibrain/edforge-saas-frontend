/**
 * Gate times (design screen pending-devices-punches): a day's first tap in and
 * last tap out, joined to who was expected. Tap times are the school's wall
 * clock ("HH:MM"), as the punch read sends them.
 */
import { localDigits } from '@edforge/date-utils'

export interface GatePunch {
  personId: string
  firstIn?: string
  lastOut?: string
}

export interface GatePerson {
  id: string
  name: string
  /** The job, or the student's number. */
  sub: string
  /** The person's own photo, where the list that names them carries one. */
  photoUrl?: string | null
}

export interface GateTap extends GatePerson {
  /** Minutes after midnight. */
  in: number
  out: number | null
  late: boolean
}

export function minutesOf(clock: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(clock ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/** Minutes after midnight in the reader's words; `bare` drops the AM or PM, as "after the 9:00 start" is written. */
export function wallTime(minutes: number, language: string, bare = false): string {
  const format = new Intl.DateTimeFormat(language.startsWith('ne') ? 'ne-NP' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
  const parts = format.formatToParts(new Date(Date.UTC(2000, 0, 1, Math.floor(minutes / 60), minutes % 60)))
  const words = parts.filter((p) => !bare || p.type !== 'dayPeriod').map((p) => p.value)
  // Parts keep the narrow no-break space that `format` writes as a plain one.
  return localDigits(words.join('').replace(/\u202f/g, ' ').trim(), language)
}

/** Who tapped in, earliest first, and who was expected and didn't. `isLate` says whom to draw late. */
export function gateDay(people: readonly GatePerson[], punches: readonly GatePunch[], isLate: (id: string, at: number) => boolean): { inn: GateTap[]; away: GatePerson[] } {
  const byId = new Map(punches.map((p) => [p.personId, p]))
  const inn: GateTap[] = []
  const away: GatePerson[] = []
  for (const person of people) {
    const punch = byId.get(person.id)
    const at = minutesOf(punch?.firstIn)
    if (at === null) away.push(person)
    else inn.push({ ...person, in: at, out: minutesOf(punch?.lastOut), late: isLate(person.id, at) })
  }
  inn.sort((a, b) => a.in - b.in || a.name.localeCompare(b.name))
  return { inn, away }
}

/** The line's ends, on the half hour: the drawn morning, widened to hold every tap. */
export function gateWindow(times: readonly number[], base: { from: number; to: number }): { from: number; to: number } {
  const from = Math.min(base.from, ...times.map((t) => Math.floor(t / 30) * 30))
  const to = Math.max(base.to, ...times.map((t) => Math.ceil((t + 1) / 30) * 30))
  return { from, to }
}

export interface GateStack<T> {
  /** The middle of the bin, in minutes. */
  at: number
  taps: T[]
}

export function gateStacks<T extends { in: number }>(taps: readonly T[], from: number, width: number): GateStack<T>[] {
  const bins = new Map<number, T[]>()
  for (const tap of taps) {
    const bin = Math.floor((tap.in - from) / width)
    const list = bins.get(bin)
    if (list) list.push(tap)
    else bins.set(bin, [tap])
  }
  return [...bins.entries()].sort(([a], [b]) => a - b).map(([bin, list]) => ({ at: from + bin * width + width / 2, taps: list }))
}

export interface GateClass {
  key: string
  grade: string
  section: string
  total: number
  inn: number
  late: number
}

/** One row a class, in grade then section order. */
export function gateClasses(students: readonly { id: string; grade: string; section: string }[], taps: readonly GateTap[]): GateClass[] {
  const byId = new Map(taps.map((t) => [t.id, t]))
  const rows = new Map<string, GateClass>()
  for (const s of students) {
    const key = classKey(s.grade, s.section)
    const row = rows.get(key) ?? { key, grade: s.grade, section: s.section, total: 0, inn: 0, late: 0 }
    const tap = byId.get(s.id)
    row.total += 1
    if (tap) row.inn += 1
    if (tap?.late) row.late += 1
    rows.set(key, row)
  }
  return [...rows.values()].sort((a, b) => a.grade.localeCompare(b.grade, undefined, { numeric: true }) || a.section.localeCompare(b.section))
}

export const classKey = (grade: string, section: string) => `${grade}-${section}`
