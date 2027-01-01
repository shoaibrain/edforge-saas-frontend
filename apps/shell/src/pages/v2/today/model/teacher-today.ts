/**
 * A teacher's Today (lens "teacher", TD-3): the next class is the whole card,
 * the bell under it hollows the periods that aren't theirs, and "Your day"
 * lists the class on now and the next two. Pure: the teacher's own dated
 * timetable, the school's bell and each class's attendance today.
 */
import type { OverviewBellPeriod } from '@edforge/ui'
import { minutesOf } from '../../../../lib/teacher-day'
import type { DayClassPeriod } from './leader-items'
import { clock, plural, TIMES_UNREAD } from './words'

export interface BellSlot {
  periodId: string
  name: string
  startTime: string
  endTime: string
  /** A break or lunch. */
  pause: boolean
}

export interface ClassAttendance {
  studentCount: number
  state: 'not_started' | 'in_progress' | 'complete' | 'empty'
  /** Present and late, once the class is marked. */
  inCount?: number
}

interface TeacherCard {
  eyebrow: string
  title: string
  line: string
  sectionId: string
  /** Take attendance opens this class's roll, until it's marked. */
  takeAttendance: boolean
}

interface TeacherDayRow {
  key: string
  time: string
  per: string
  now?: boolean
  title: string
  sub: string
  sectionId: string
}

export interface TeacherTodayView {
  card: TeacherCard | null
  bell: { periods: OverviewBellPeriod[]; now: number; current?: string; next?: string; end: string; label: string } | null
  day: { summary: string; rows: TeacherDayRow[]; more: number } | null
  /** Their classes that ended with no attendance, each with its roll still to take. */
  unmarked: Array<{ key: string; title: string; sub: string; sectionId: string }>
}

const isUnmarked = (a: ClassAttendance | undefined, expected: boolean | undefined) => expected !== false && (a?.state === 'not_started' || a?.state === 'in_progress')

/** A subject class that has ended with no attendance, so whether it takes any must be asked. A class with no course keeps the day's register. */
export function endedOpen(periods: readonly DayClassPeriod[], attendance: ReadonlyMap<string, ClassAttendance>, now: string): boolean {
  return periods.some((p) => !!p.courseName && t(p.endTime) <= minutesOf(now) && isUnmarked(attendance.get(p.sectionId), undefined))
}

const COVER_UNAVAILABLE = 'Cover unavailable'
const t = (s: string | null) => (s ? minutesOf(s) : Number.NaN)
// A class named after its subject ("Grade 7 Mathematics") doesn't name it twice.
/** The class name already says its course, as whole words: "Art" is not in "Earth Science". */
const says = (name: string, course: string) => ` ${name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')} `.includes(` ${course.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `)
const titleOf = (p: DayClassPeriod) => (p.courseName && !says(p.sectionName, p.courseName) ? `${p.sectionName}, ${p.courseName}` : p.sectionName)

function inWords(mins: number): string {
  if (mins < 60) return `in ${plural(mins, 'minute')}`
  const h = Math.round(mins / 60)
  return `in ${plural(h, 'hour')}`
}

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1)
}

// The design gives the next class its size and each later one only its room and lesson.
function subOf(p: DayClassPeriod, a: ClassAttendance | undefined, isNow: boolean, isNext: boolean, lesson: string | undefined): string {
  const room = p.room ?? undefined
  if (isNow && a?.state === 'complete' && a.inCount !== undefined) return ['Marked', `${a.inCount} of ${a.studentCount} in`, room].filter(Boolean).join(' · ')
  return [room, isNext && a && plural(a.studentCount, 'student'), lesson && lowerFirst(lesson)].filter(Boolean).join(' · ')
}

function ordered(periods: readonly DayClassPeriod[]): DayClassPeriod[] {
  return [...periods].filter((p) => !Number.isNaN(t(p.startTime)) && !Number.isNaN(t(p.endTime))).sort((a, b) => t(a.startTime) - t(b.startTime))
}

function shownOf(mine: readonly DayClassPeriod[], at: number): DayClassPeriod[] {
  const current = mine.find((p) => t(p.startTime) <= at && at < t(p.endTime))
  return [current, ...mine.filter((p) => t(p.startTime) > at)].filter((p): p is DayClassPeriod => !!p).slice(0, 3)
}

/** The bell's period (not a pause) holding a time of day, "Period 8". */
export function periodAt(bell: readonly BellSlot[], hhmm: string): string | undefined {
  const at = minutesOf(hhmm)
  return bell.find((s) => !s.pause && minutesOf(s.startTime) <= at && at < minutesOf(s.endTime))?.name
}

/** The classes "Your day" lists at `now` (the one on now and the next two), for reading their lessons. */
export function shownSections(periods: readonly DayClassPeriod[], now: string): string[] {
  return shownOf(ordered(periods), minutesOf(now)).map((p) => p.sectionId)
}

export function teacherToday(o: {
  periods: readonly DayClassPeriod[]
  bell: readonly BellSlot[]
  attendance: ReadonlyMap<string, ClassAttendance>
  now: string
  /** The day's lesson title by class, where the teacher planned one. */
  lessons?: ReadonlyMap<string, string>
  /** The server couldn't read who is covering: say so where the room would be, never the room as if nobody covers. */
  coverUnavailable?: boolean
  /** The school's clock is unread: every class of the day by name, no time and nothing that depends on one. */
  timeless?: boolean
  /** False for a class that takes no attendance. */
  expected?: ReadonlyMap<string, boolean | undefined>
  /** Who takes attendance is still being read: no ended class is judged yet. */
  expectedLoading?: boolean
}): TeacherTodayView {
  const at = minutesOf(o.now)
  const mine = ordered(o.coverUnavailable ? o.periods.map((p) => ({ ...p, room: COVER_UNAVAILABLE })) : o.periods)
  const ownPeriods = new Set(mine.map((p) => p.classPeriodId))
  const slots = [...o.bell].sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))

  if (o.timeless) {
    return {
      card: null,
      bell: null,
      unmarked: [],
      day: mine.length
        ? {
            summary: `${plural(mine.length, 'class', 'classes')} today. ${TIMES_UNREAD}`,
            rows: mine.map((p) => ({ key: `${p.sectionId}-${p.classPeriodId}`, time: '', per: '', title: titleOf(p), sub: [p.periodName, p.room].filter(Boolean).join(' · '), sectionId: p.sectionId })),
            more: 0,
          }
        : null,
    }
  }

  const bellNow = slots.find((s) => minutesOf(s.startTime) <= at && at < minutesOf(s.endTime) && !s.pause)
  const current = mine.find((p) => t(p.startTime) <= at && at < t(p.endTime))
  const upcoming = mine.filter((p) => t(p.startTime) > at)
  const next = upcoming[0]
  const done = mine.filter((p) => t(p.endTime) <= at).length
  const after = current ? upcoming.length : Math.max(upcoming.length - 1, 0)
  const last = slots[slots.length - 1]

  // A class running with no attendance comes before the next one: its roll is the job now.
  const running = current && isUnmarked(o.attendance.get(current.sectionId), o.expected?.get(current.sectionId)) ? current : undefined
  const card: TeacherCard | null = running
    ? {
        eyebrow: 'Now',
        title: titleOf(running),
        line: [`Until ${clock(running.endTime!)}`, running.periodName, running.room, plural(o.attendance.get(running.sectionId)!.studentCount, 'student')].filter(Boolean).join(' · '),
        sectionId: running.sectionId,
        takeAttendance: true,
      }
    : next
    ? {
        eyebrow: `Next · ${inWords(t(next.startTime) - at)}`,
        title: titleOf(next),
        line: [clock(next.startTime!), next.periodName, next.room, o.attendance.get(next.sectionId) && plural(o.attendance.get(next.sectionId)!.studentCount, 'student')].filter(Boolean).join(' · '),
        sectionId: next.sectionId,
        takeAttendance: o.attendance.get(next.sectionId)?.state !== 'complete',
      }
    : null

  const bell = last
    ? {
        periods: slots.map((s) => ({ start: minutesOf(s.startTime), end: minutesOf(s.endTime), pause: s.pause, own: ownPeriods.has(s.periodId) })),
        now: at,
        current: bellNow?.name,
        next: after > 0 ? `${plural(after, 'more class', 'more classes')} after this one` : undefined,
        end: `Dismissal ${clock(last.endTime)}`,
        label: [
          bellNow && `${bellNow.name} of ${slots.filter((s) => !s.pause).length}.`,
          next && `Your next class is at ${clock(next.startTime!)}, ${inWords(t(next.startTime) - at)}.`,
          `School ends at ${clock(last.endTime)}.`,
        ].filter(Boolean).join(' '),
      }
    : null

  // The register is one for each class and day, so a class that met twice is named once, at its first meeting.
  const ended = mine.filter((p) => t(p.endTime) <= at)
  const open = o.expectedLoading ? [] : ended.filter((p, i) => isUnmarked(o.attendance.get(p.sectionId), o.expected?.get(p.sectionId)) && ended.findIndex((x) => x.sectionId === p.sectionId) === i)
  const openIds = new Set(open.map((p) => p.sectionId))
  // "Done" is said of a class only once its attendance is known to need nothing.
  const settled = o.expectedLoading || ended.some((p) => !o.attendance.has(p.sectionId)) ? undefined : ended.filter((p) => !openIds.has(p.sectionId)).length
  const total = `${plural(mine.length, 'class', 'classes')} today`
  const missing = open.length === 0 ? '' : mine.length === 1 ? ' Attendance isn’t taken.' : ` Attendance isn’t taken for ${open.length}.`

  const shown = shownOf(mine, at)
  const day = mine.length
    ? {
        summary: `${total}${settled === undefined || (open.length > 0 && settled === 0) ? '' : `, ${settled} done`}.${missing}`,
        rows: shown.map((p) => {
          const isNow = p === current
          return { key: `${p.sectionId}-${p.classPeriodId}`, time: clock(p.startTime!), per: isNow ? 'Now' : p.periodName ?? '', now: isNow || undefined, title: titleOf(p), sub: subOf(p, o.attendance.get(p.sectionId), isNow, p === next, o.lessons?.get(p.sectionId)), sectionId: p.sectionId }
        }),
        more: Math.max(mine.length - done - shown.length, 0),
      }
    : null

  const unmarked = open.map((p) => ({ key: `${p.sectionId}-${p.classPeriodId}`, title: `${titleOf(p)}: attendance isn’t taken`, sub: [p.periodName, `ended at ${clock(p.endTime!)}`].filter(Boolean).join(' '), sectionId: p.sectionId }))
  return { card, bell, day, unmarked }
}
