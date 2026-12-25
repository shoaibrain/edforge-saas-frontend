/**
 * "This week" on a leader's Today (coordinator's rule, 24 Dec): from tomorrow
 * through the next 7 days, at most three rows, shown in date order. They are
 * picked by importance (and on one day, the more important first): an exam period first, then an event that takes whole
 * grades out of class (the most students first, then the earliest), then a
 * whole-school event, the earliest first. An event for part of a grade doesn't show. The summary appears only
 * when an exam period starts in the window: the day it begins, and the day
 * teachers hand the papers in.
 */
import { clock } from './words'

export const WEEK_TITLE = 'This week'
const DAYS = 7
const MAX_ROWS = 3
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export interface WeekExam {
  examId: string
  examName: string
  startDate: string
  endDate: string
  gradeLevels?: readonly string[]
}

export interface WeekEvent {
  eventKey: string
  eventType: string
  description: string
  isAllDay?: boolean
  startTime?: string
  endTime?: string
  audience?: string
  category?: string
  gradeLevelScope?: readonly string[]
  location?: string
  expectedHeadcount?: number
}

interface WeekRow {
  key: string
  /** The day the row opens, YYYY-MM-DD. */
  on: string
  day: string
  date: string
  title: string
  sub: string
}

export interface WeekView {
  summary?: string
  rows: WeekRow[]
  foot: { text: string; label: string; to: 'calendar/week'; aria: string }
}

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}
const isoOf = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10)
const weekday = (iso: string) => WEEKDAYS[new Date(dayNumber(iso) * 86_400_000).getUTCDay()]
const shortDate = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}`
}
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** "4 PM", "4:30 PM": the hour alone when it is on the hour, as the design's summary writes it. */
function hourWords(hhmm: string): string {
  return clock(hhmm).replace(':00 ', ' ')
}

/** "Grades 6 to 12", in the school's grade order. */
function gradesWords(grades: readonly string[]): string {
  const rank = (g: string) => (Number.isNaN(Number(g)) ? -1 : Number(g))
  const sorted = [...grades].sort((a, b) => rank(a) - rank(b))
  if (sorted.length === 1) return `Grade ${sorted[0]}`
  return `Grades ${sorted[0]} to ${sorted[sorted.length - 1]}`
}

/** The days from tomorrow through the next 7, for the day-by-day events read. */
export function weekDays(today: string): string[] {
  const start = dayNumber(today)
  return Array.from({ length: DAYS }, (_, i) => isoOf(start + i + 1))
}

/** The faculty deadline for an exam period's papers: the last assessment event for staff before it starts. */
function papersDeadline(events: ReadonlyMap<string, readonly WeekEvent[]>, start: string) {
  let found: { day: string; e: WeekEvent } | undefined
  for (const [day, list] of events) {
    if (day >= start) continue
    for (const e of list) if (e.audience === 'faculty' && e.category === 'assessment' && e.startTime && (!found || day >= found.day)) found = { day, e }
  }
  return found
}

export function thisWeek(o: {
  today: string
  exams: readonly WeekExam[]
  /** Day -> that day's events, for the days weekDays() names. */
  events: ReadonlyMap<string, readonly WeekEvent[]>
  /** Grade -> its students, from the homerooms. */
  gradeSize: ReadonlyMap<string, number>
}): WeekView | null {
  const days = weekDays(o.today)
  const first = days[0], last = days[days.length - 1]
  const periods = o.exams.filter((x) => x.startDate >= first && x.startDate <= last && x.endDate > x.startDate).sort((a, b) => a.startDate.localeCompare(b.startDate))

  type Pick = { tier: number; day: string; at: string; students?: number; row: WeekRow }
  const picks: Pick[] = periods.map((x) => ({
    tier: 0, day: x.startDate, at: '00:00',
    row: {
      key: `exam-${x.examId}`, on: x.startDate, day: weekday(x.startDate), date: shortDate(x.startDate), title: `${x.examName} begin`,
      sub: [x.gradeLevels?.length ? gradesWords(x.gradeLevels) : '', `until ${shortDate(x.endDate)}`].filter(Boolean).join(' · '),
    },
  }))

  let count = 0
  for (const day of days) {
    for (const e of o.events.get(day) ?? []) {
      // The calendar's own marking of a school day, or of a day off, is not an event.
      const named = !!e.description.trim()
      if (!named && (e.eventType === 'instructional_day' || e.eventType === 'non_instructional_day')) continue
      count++
      // An event with no name would draw as a blank row.
      if (!named || e.eventType === 'exam_window' || e.audience === 'faculty') continue
      const grades = e.gradeLevelScope ?? []
      const students = grades.reduce((n, g) => n + (o.gradeSize.get(g) ?? Infinity), 0)
      const whole = grades.length > 0 && (e.eventType === 'conference_day' || (e.expectedHeadcount ?? 0) >= students)
      const tier = grades.length === 0 ? (e.audience === 'all' || !e.audience ? 2 : -1) : whole ? 1 : -1
      if (tier < 0) continue
      picks.push({ tier, day, at: e.startTime ?? '00:00', students: tier === 1 ? students : undefined, row: { key: `${day}-${e.eventKey}`, on: day, day: weekday(day), date: shortDate(day), title: e.description, sub: subOf(e) } })
    }
  }

  const rows = picks
    .sort((a, b) => a.tier - b.tier || (b.students ?? 0) - (a.students ?? 0) || a.day.localeCompare(b.day) || a.at.localeCompare(b.at))
    .slice(0, MAX_ROWS)
    .sort((a, b) => a.day.localeCompare(b.day) || a.tier - b.tier || (b.students ?? 0) - (a.students ?? 0) || a.at.localeCompare(b.at))
    .map((p) => p.row)
  if (rows.length === 0) return null

  const period = periods[0]
  const due = period && papersDeadline(o.events, period.startDate)
  const summary = period
    ? [`Exams begin ${weekday(period.startDate)}.`, due && `Teachers hand them in ${weekday(due.day)} by ${hourWords(due.e.startTime!)}.`].filter(Boolean).join(' ')
    : undefined

  return {
    summary,
    rows,
    foot: { text: `${count} ${count === 1 ? 'event' : 'events'} in the next 7 days`, label: 'See the calendar', to: 'calendar/week', aria: 'See the calendar at this week' },
  }
}

/** "1:00 to 4:00 PM in the teachers’ rooms · 46 families" for a conference day; "Health room, 12:15 PM · 52 students" otherwise. */
function subOf(e: WeekEvent): string {
  const n = e.expectedHeadcount
  if (e.eventType === 'conference_day') {
    const span = e.startTime && e.endTime ? `${clock(e.startTime).replace(/ (AM|PM)$/, sameHalf(e.startTime, e.endTime) ? '' : ' $1')} to ${clock(e.endTime)}` : ''
    return [[span, e.location && `in ${placeWords(e.location)}`].filter(Boolean).join(' '), n && `${n} families`].filter(Boolean).join(' · ')
  }
  return [[e.location, e.isAllDay || !e.startTime ? '' : clock(e.startTime)].filter(Boolean).join(', '), n && `${n} students`].filter(Boolean).join(' · ')
}

/** "the teachers’ rooms"; a numbered room keeps its name: "Room 203". */
function placeWords(where: string): string {
  return /^Rooms? \d/.test(where) ? where : `the ${lowerFirst(where)}`
}

function sameHalf(a: string, b: string): boolean {
  return Number(a.slice(0, 2)) < 12 === Number(b.slice(0, 2)) < 12
}

/**
 * The summary on a day when nothing needs the leader and every exam paper is
 * written: "Nothing else needs you today. Exams begin Friday." The papers'
 * deadline is left out, since nothing is left to hand in.
 */
export function calmWeek(v: WeekView): WeekView {
  const begins = v.summary?.match(/^Exams begin \w+\./)?.[0]
  return { ...v, summary: ['Nothing else needs you today.', begins].filter(Boolean).join(' ') }
}
