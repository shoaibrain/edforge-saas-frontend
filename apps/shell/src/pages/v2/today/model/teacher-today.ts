/**
 * A teacher's Today (lens "teacher", TD-3): the next class is the whole card,
 * the bell under it hollows the periods that aren't theirs, and "Your day"
 * lists the class on now and the next two. Pure: the teacher's own dated
 * timetable, the school's bell and each class's attendance today.
 */
import type { OverviewBellPeriod } from '@edforge/ui'
import { minutesOf } from '../../../../lib/teacher-day'
import type { DayClassPeriod } from './leader-items'
import { clock, plural } from './words'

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

export interface TeacherCard {
  eyebrow: string
  title: string
  line: string
  sectionId: string
  /** Take attendance opens this class's roll, until it's marked. */
  takeAttendance: boolean
}

export interface TeacherDayRow {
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
}

const t = (s: string | null) => (s ? minutesOf(s) : Number.NaN)
const titleOf = (p: DayClassPeriod) => (p.courseName ? `${p.sectionName}, ${p.courseName}` : p.sectionName)

function inWords(mins: number): string {
  if (mins < 60) return `in ${plural(mins, 'minute')}`
  const h = Math.round(mins / 60)
  return `in ${plural(h, 'hour')}`
}

function subOf(p: DayClassPeriod, a: ClassAttendance | undefined, isNow: boolean): string {
  const room = p.room ?? undefined
  if (isNow && a?.state === 'complete' && a.inCount !== undefined) return ['Marked', `${a.inCount} of ${a.studentCount} in`, room].filter(Boolean).join(' · ')
  return [room, a && plural(a.studentCount, 'student')].filter(Boolean).join(' · ')
}

export function teacherToday(o: { periods: readonly DayClassPeriod[]; bell: readonly BellSlot[]; attendance: ReadonlyMap<string, ClassAttendance>; now: string }): TeacherTodayView {
  const at = minutesOf(o.now)
  const mine = [...o.periods].filter((p) => !Number.isNaN(t(p.startTime)) && !Number.isNaN(t(p.endTime))).sort((a, b) => t(a.startTime) - t(b.startTime))
  const ownPeriods = new Set(mine.map((p) => p.classPeriodId))
  const slots = [...o.bell].sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))

  const bellNow = slots.find((s) => minutesOf(s.startTime) <= at && at < minutesOf(s.endTime) && !s.pause)
  const current = mine.find((p) => t(p.startTime) <= at && at < t(p.endTime))
  const upcoming = mine.filter((p) => t(p.startTime) > at)
  const next = upcoming[0]
  const done = mine.filter((p) => t(p.endTime) <= at).length
  const after = current ? upcoming.length : Math.max(upcoming.length - 1, 0)
  const last = slots[slots.length - 1]

  const card: TeacherCard | null = next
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

  const shown = [current, ...upcoming].filter((p): p is DayClassPeriod => !!p).slice(0, 3)
  const day = mine.length
    ? {
        summary: `${plural(mine.length, 'class', 'classes')} today, ${done} done.`,
        rows: shown.map((p) => {
          const isNow = p === current
          return { key: `${p.sectionId}-${p.classPeriodId}`, time: clock(p.startTime!), per: isNow ? 'Now' : p.periodName ?? '', now: isNow || undefined, title: titleOf(p), sub: subOf(p, o.attendance.get(p.sectionId), isNow), sectionId: p.sectionId }
        }),
        more: Math.max(mine.length - done - shown.length, 0),
      }
    : null

  return { card, bell, day }
}
