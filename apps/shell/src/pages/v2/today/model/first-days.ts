/** The words and counts of a new school's countdown and first morning (design shell/today/new-school). */
import { plural } from './words'

export interface Person {
  staffId: string
  firstName?: string
  lastSurname?: string
  accessStatus?: string
  employmentStatus?: string
  telephones?: readonly { telephoneNumber: string; telephoneNumberTypeDescriptor?: string }[]
}

const ENDED = new Set(['terminated', 'resigned', 'retired'])

/** Who has signed in, from each staff member's access status; homeroom teachers come first among those who haven't. */
export function signedIn<T extends Person>(staff: readonly T[], homerooms: readonly { name: string; teacherId: string }[]) {
  const current = staff.filter((p) => !p.employmentStatus || !ENDED.has(p.employmentStatus))
  const signed = current.filter((p) => p.accessStatus === 'active')
  const room = new Map(homerooms.filter((h) => h.teacherId).map((h) => [h.teacherId, h.name]))
  const waiting = current
    .filter((p) => p.accessStatus !== 'active')
    .map((p) => ({
      staffId: p.staffId,
      name: [p.firstName, p.lastSurname].filter(Boolean).join(' '),
      line: room.has(p.staffId) ? `Homeroom ${room.get(p.staffId)}` : '',
      phone: (p.telephones?.find((t) => t.telephoneNumberTypeDescriptor === 'mobile') ?? p.telephones?.[0])?.telephoneNumber,
    }))
    .sort((a, b) => Number(!a.line) - Number(!b.line) || a.name.localeCompare(b.name))
  return { total: current.length, signed, waiting }
}

export const weekday = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
export const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const monthDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })

export function countdownWords(today: string, firstDay: string, homerooms: readonly { teacherId: string }[], total: number, signed: readonly { staffId: string }[]) {
  const days = Math.round((Date.parse(firstDay) - Date.parse(today)) / 86_400_000)
  const ids = new Set(signed.map((p) => p.staffId))
  const ready = homerooms.filter((h) => ids.has(h.teacherId)).length
  const staffLine = `${signed.length} of ${total} staff have signed in`
  return {
    headline: `${days < 7 ? weekday(firstDay) : monthDay(firstDay)} is the first day`,
    line: homerooms.length ? `${staffLine}, and ${ready} of ${plural(homerooms.length, 'homeroom is', 'homerooms are')} ready.` : `${staffLine}.`,
  }
}

export function morningWords(registers: readonly { sectionId: string; studentCount: number; recordedCount: number; presentCount?: number }[]) {
  const waiting = registers.filter((r) => !(r.recordedCount > 0 && r.recordedCount >= r.studentCount)).map((r) => r.sectionId)
  const inCount = registers.length - waiting.length
  const students = registers.reduce((n, r) => n + r.studentCount, 0)
  const counted = registers.every((r) => r.presentCount !== undefined || r.recordedCount === 0)
  const present = registers.reduce((n, r) => n + (r.presentCount ?? 0), 0)
  return {
    waiting,
    headline: `${inCount} of ${plural(registers.length, 'class is', 'classes are')} in`,
    line: counted ? `${present} of ${plural(students, 'student is', 'students are')} here so far.` : '',
  }
}

export const seatsSaid = (all: number, away: number) => (away ? `${all - away} here, ${away} absent` : `All ${all} are here`)

/** A teacher's lessons on the first day, the homeroom's first one starting with attendance. */
export function teacherDay(today: string, firstDay: string, homeroom: string, periods: readonly { sectionName: string; courseName?: string | null; room?: string | null; startTime?: string | null }[]) {
  const soon = Date.parse(firstDay) - Date.parse(today) < 7 * 86_400_000
  const rows = periods
    .filter((p): p is typeof p & { startTime: string } => !!p.startTime)
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((p, i) => {
      const lesson = [p.courseName, p.room].filter(Boolean).join(' · ')
      const attendance = i === 0 && p.sectionName === homeroom
      return { time: p.startTime, what: p.sectionName, where: attendance ? ['Attendance', lesson].filter(Boolean).join(', then ') : lesson }
    })
  return { when: soon ? weekday(firstDay) : shortDay(firstDay), title: soon ? `Your ${weekday(firstDay)}` : 'Your first day', rows }
}
