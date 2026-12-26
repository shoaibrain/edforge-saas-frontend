/**
 * "Coming up" on a teacher's Today (coordinator's rule, 24 Dec): the next
 * things outside class over the coming 7 days, at most three, earliest first.
 * First what names the teacher, their homeroom or their classes (an event
 * they run, their homeroom's parent meetings, an exam period for a grade
 * they teach), then staff events nobody is named for. Families booked shows
 * only where the meeting read answers; the exam row says where the teacher
 * proctors only where their own duties read answers (edforge #2534).
 */
import { clock, plural } from './words'

export const COMING_UP_TITLE = 'Coming up'
const MAX_ROWS = 3
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export interface UpEvent {
  eventKey: string
  eventType: string
  description: string
  startTime?: string
  endTime?: string
  audience?: string
  gradeLevelScope?: readonly string[]
  location?: string
  responsibleStaffIds?: readonly string[]
}

export interface UpExam {
  examId: string
  examName: string
  startDate: string
  endDate: string
  gradeLevels?: readonly string[]
}

/** One of the teacher's own exam duties. */
export interface UpDuty {
  examId: string
  startTime: string
  room: string
  gradeLevel: string
  subject: string
}

export interface UpMeeting {
  date: string
  /** The teacher's own times that day. */
  times: readonly { startTime: string; endTime: string; location?: string }[]
  /** Families of the homeroom with a time; undefined when the school doesn't book meetings. */
  booked?: number
}

interface UpRow {
  key: string
  /** The day the row opens, YYYY-MM-DD. */
  on: string
  time: string
  per: string
  title: string
  sub?: string
}

export interface ComingUpView {
  summary: string
  rows: UpRow[]
  count: number
}

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}
const isoOf = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10)
const weekday = (iso: string) => WEEKDAYS[new Date(dayNumber(iso) * 86_400_000).getUTCDay()]
const hhmm = (s: string) => s.slice(0, 5)

/** Today and the six days after it. */
/** The one span Today's events are read over: today and the seven days after it. */
export const eventSpan = (today: string) => [today, isoOf(dayNumber(today) + 7)] as const

export function upDays(today: string): string[] {
  const start = dayNumber(today)
  return Array.from({ length: 7 }, (_, i) => isoOf(start + i))
}

export function comingUp(o: {
  today: string
  now: string
  events: ReadonlyMap<string, readonly UpEvent[]>
  exams: readonly UpExam[]
  staffId?: string
  grades: ReadonlySet<string>
  homeroom?: { name: string; studentCount: number }
  meeting?: UpMeeting
  /** The teacher's own exam duties by day; a day with no answer says nothing. */
  duties?: ReadonlyMap<string, readonly UpDuty[]>
  /** The bell's period holding a time today, "Period 8". */
  periodAt: (hhmm: string) => string | undefined
}): ComingUpView | null {
  const days = upDays(o.today)
  type Pick = { tier: number; day: string; at: string; row: UpRow }
  const picks: Pick[] = []
  const tile = (day: string, at: string) => ({ time: clock(at), per: day === o.today ? o.periodAt(at) ?? 'Today' : weekday(day) })
  const ahead = (day: string, at: string) => day > o.today || hhmm(at) > o.now

  const meeting = o.meeting && o.homeroom && o.meeting.times.length ? o.meeting : undefined
  if (meeting && o.homeroom && days.includes(meeting.date)) {
    const times = [...meeting.times].sort((a, b) => a.startTime.localeCompare(b.startTime))
    const first = times[0], last = times[times.length - 1]
    if (ahead(meeting.date, first.startTime)) {
      const place = [first.location, `until ${clock(hhmm(last.endTime))}`].filter(Boolean).join(', ')
      const booked = meeting.booked !== undefined ? `${meeting.booked} of ${plural(o.homeroom.studentCount, 'family', 'families')} booked` : undefined
      picks.push({ tier: 0, day: meeting.date, at: hhmm(first.startTime), row: { key: `meeting-${meeting.date}`, on: meeting.date, ...tile(meeting.date, hhmm(first.startTime)), title: `Parent-teacher meetings, Grade ${o.homeroom.name.replace(/^Grade\s+/, '')}`, sub: [place, booked].filter(Boolean).join(' · ') } })
    }
  }

  let count = 0
  const sittings: { day: string; e: UpEvent }[] = []
  for (const day of days) {
    for (const e of o.events.get(day) ?? []) {
      count++
      if (e.eventType === 'exam_window') { sittings.push({ day, e }); continue }
      if (!e.startTime || !ahead(day, e.startTime)) continue
      if (e.eventType === 'conference_day' && meeting) continue
      const named = !!o.staffId && (e.responsibleStaffIds ?? []).includes(o.staffId)
      const staff = !e.responsibleStaffIds?.length && e.audience === 'faculty'
      if (!named && !staff) continue
      picks.push({ tier: named ? 0 : 1, day, at: hhmm(e.startTime), row: { key: `${day}-${e.eventKey}`, on: day, ...tile(day, hhmm(e.startTime)), title: e.description, sub: e.location } })
    }
  }

  for (const x of o.exams) {
    // With no classes yet there is no grade to narrow by: what the whole staff has next.
    if (!days.includes(x.startDate) || (o.grades.size > 0 && !(x.gradeLevels ?? []).some((g) => o.grades.has(g)))) continue
    const first = sittings
      .filter((s) => s.day === x.startDate && s.e.startTime && (s.e.gradeLevelScope ?? []).some((g) => o.grades.has(g)))
      .sort((a, b) => a.e.startTime!.localeCompare(b.e.startTime!))[0]
    const at = first ? hhmm(first.e.startTime!) : undefined
    if (at && !ahead(x.startDate, at)) continue
    const duty = [...(o.duties?.get(x.startDate) ?? [])].filter((d) => d.examId === x.examId).sort((a, b) => a.startTime.localeCompare(b.startTime))[0]
    const sub = duty ? `You proctor ${duty.room} · Grade ${duty.gradeLevel} ${duty.subject}` : undefined
    picks.push({ tier: 0, day: x.startDate, at: at ?? '00:00', row: { key: `exam-${x.examId}`, on: x.startDate, time: at ? clock(at) : weekday(x.startDate), per: at ? (x.startDate === o.today ? o.periodAt(at) ?? 'Today' : weekday(x.startDate)) : '', title: `${x.examName} begin`, ...(sub && { sub }) } })
  }

  const rows = picks
    .sort((a, b) => a.tier - b.tier || a.day.localeCompare(b.day) || a.at.localeCompare(b.at))
    .slice(0, MAX_ROWS)
    .sort((a, b) => a.day.localeCompare(b.day) || a.at.localeCompare(b.at))
    .map((p) => p.row)
  if (rows.length === 0) return null
  return { summary: `Your next ${plural(rows.length, 'thing')} outside class.`, rows, count }
}
