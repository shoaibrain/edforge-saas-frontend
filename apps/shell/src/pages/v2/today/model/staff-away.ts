/**
 * The principal's "Staff away" block: who is on approved leave today, why in
 * the drawn words, and when they're back; then who the office hasn't marked
 * in. A reason the design doesn't word (anything but training) stays private:
 * sick and personal leave show only their kind.
 */
import { clock } from './words'

export interface AwayLeave {
  staffId: string
  staffName: string
  leaveType: string
  durationType?: string
  startDate: string
  endDate: string
  reason?: string
}

export interface StaffName {
  staffId: string
  name: string
  /** "Teacher · Spanish": the part after the dot is what they teach. */
  title?: string
}

export interface StaffAwayRow {
  key: string
  staffId: string
  name: string
  sub: string
  warning?: boolean
  subject?: string
}

export interface StaffAwayView {
  summary: string
  rows: StaffAwayRow[]
  foot?: { text: string; label: string; to: string; aria: string }
}

export const STAFF_AWAY_TITLE = 'Staff away'
const MAX_ROWS = 5
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const utc = (d: string) => new Date(`${d}T00:00:00Z`)
const nextDay = (d: string) => new Date(utc(d).getTime() + 86_400_000).toISOString().slice(0, 10)
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

function why(l: AwayLeave): string {
  const part = l.durationType === 'half_day_am' ? ', this morning' : l.durationType === 'half_day_pm' ? ', this afternoon' : ''
  if (l.leaveType === 'sick') return `Off sick${part}`
  if (l.leaveType === 'professional_development') return l.reason?.trim() || 'Training'
  if (l.leaveType === 'personal') return `Personal${part}`
  return `On leave${part}`
}

/** The first school day after the leave, from the school's own calendar; unknown without it. */
function backOn(endDate: string, today: string, schoolDays: ReadonlySet<string> | undefined): string | null {
  if (!schoolDays) return null
  let d = nextDay(endDate)
  for (let i = 0; i < 31 && !schoolDays.has(d); i++) d = nextDay(d)
  if (!schoolDays.has(d)) return null
  if (d === nextDay(today)) return 'back tomorrow'
  const day = utc(d)
  return `back ${WEEKDAY[day.getUTCDay()]}, ${MONTH[day.getUTCMonth()]} ${day.getUTCDate()}`
}

/** Morning leave ends at the first period from the middle of the school day. */
function inAt(bell: readonly { startTime: string; endTime: string }[]): string | null {
  if (bell.length === 0) return null
  const mid = (minutes(bell[0].startTime) + minutes(bell[bell.length - 1].endTime)) / 2
  const first = bell.find((p) => minutes(p.startTime) >= mid)
  return first ? `in at ${clock(first.startTime)}` : null
}

const subjectOf = (title?: string) => title?.split(' · ')[1]?.trim() || undefined
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function staffAwayView(o: {
  today: string
  away: readonly AwayLeave[]
  /** Staff the office hasn't marked today; empty until the office marks anyone. */
  notIn: readonly StaffName[]
  staff: ReadonlyMap<string, StaffName>
  schoolDays?: ReadonlySet<string>
  bell: readonly { startTime: string; endTime: string }[]
  inToday?: { in: number; of: number }
}): StaffAwayView | null {
  const away = o.away.filter((l) => l.startDate <= o.today && o.today <= l.endDate)
  if (away.length === 0 && o.notIn.length === 0) return null
  const rows: StaffAwayRow[] = away.map((l) => {
    const back = l.durationType === 'half_day_am' && l.endDate === o.today ? inAt(o.bell) : backOn(l.endDate, o.today, o.schoolDays)
    return { key: `away-${l.staffId}`, staffId: l.staffId, name: l.staffName, sub: back ? `${why(l)} · ${back}` : why(l), subject: subjectOf(o.staff.get(l.staffId)?.title) }
  })
  for (const p of o.notIn) rows.push({ key: `not-in-${p.staffId}`, staffId: p.staffId, name: p.name, sub: 'Not signed in yet', warning: true, subject: subjectOf(p.title) })
  const said = [
    away.length > 0 && `${plural(away.length, 'is', 'are')} away`,
    o.notIn.length > 0 && `${plural(o.notIn.length, 'isn’t', 'aren’t')} in yet`,
  ].filter(Boolean)
  return {
    summary: `${said.join(', ')}.`,
    rows: rows.slice(0, MAX_ROWS),
    foot: o.inToday ? { text: `${o.inToday.in} of ${o.inToday.of} in today`, label: 'See all', to: 'staff', aria: 'See all staff, in People' } : undefined,
  }
}
