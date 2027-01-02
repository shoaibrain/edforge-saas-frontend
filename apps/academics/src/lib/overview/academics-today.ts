/**
 * The Academics overview's selectors (P-3 `academics`, S10-01): pure functions
 * over the reads the page already makes, so the band's picture strip and its
 * columns count the same classrooms Today counts.
 */
import { registerTaken } from '@edforge/api-client/register-taken'
import { classroomsExpectedToday } from '@edforge/types'
import type { ScaleRoom } from '@edforge/ui'
import type { AttendanceOverviewResponse } from '../../services/academics.service'

type OverviewSection = AttendanceOverviewResponse['sectionCompletion']['sections'][number]

export interface YearClassroom {
  sectionId: string
  sectionName?: string | null
  isActive?: boolean
  keepsDailyRegister?: boolean
}

/** A classroom's short code for its tile: the name from its first digit ("Grade 7 A" → "7 A"), else the name. */
export function roomCode(name: string): string {
  const m = /\d.*$/.exec(name)
  return m ? m[0] : name
}

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })

/**
 * The classrooms expected to take attendance today, as the scale strip draws
 * them; null while either read is pending. The rule is Today's (T-1): the
 * overview's classrooms that are expected today and open this year, and under
 * a once-a-day policy only the ones that keep the daily register. A failed
 * classroom list leaves the overview's own list standing. Who attended is
 * shown only once the roll is complete and the server counts it.
 */
export function classroomsToday(
  overview: AttendanceOverviewResponse | undefined,
  classrooms: readonly YearClassroom[] | undefined,
  classroomsFailed: boolean,
  hrefOf: (sectionId: string, taken: boolean) => string,
): ScaleRoom[] | null {
  const all = overview?.sectionCompletion?.sections
  if (!all || overview?.sectionCompletion.unavailable || (!classrooms && !classroomsFailed)) return null
  const byId = new Map((classrooms ?? []).filter((c) => c.isActive !== false).map((c) => [c.sectionId, c]))
  const due = classroomsExpectedToday(all, classrooms ? new Set(byId.keys()) : null)
  const register = (s: OverviewSection) => (s.keepsDailyRegister ?? byId.get(s.sectionId)?.keepsDailyRegister) === true
  const counted = overview?.effectiveMode === 'daily_presence' && due.some(register) ? due.filter(register) : due
  return counted
    .map((s): ScaleRoom => {
      const name = byId.get(s.sectionId)?.sectionName || `${s.courseName ?? ''} ${s.sectionNumber ?? ''}`.trim()
      const words = name.split(/\s+/)
      // The grade is the name without its section ("Grade 7 A" → "Grade 7"), for the rows of a large school.
      const grade = words.length > 1 ? words.slice(0, -1).join(' ') : name
      const taken = registerTaken(s)
      return {
        id: s.sectionId,
        name,
        code: roomCode(name),
        grade,
        gradeShort: roomCode(grade),
        students: s.studentCount ?? 0,
        present: taken && s.presentCount !== undefined ? s.presentCount : null,
        taken,
        href: hrefOf(s.sectionId, taken),
      }
    })
    .sort((a, b) => natural(a.name, b.name))
}

export interface ComingUpItem {
  id: string
  title: string
  /** ISO day. */
  start: string
  /** ISO day, when it runs past its first day. */
  end?: string
}

export interface CalendarBlockLike {
  blockId: string
  blockName: string
  startDate: string
  endDate: string
}

export interface ExamLike {
  examId: string
  examName: string
  status: string
  startDate?: string | null
  endDate?: string | null
}

/**
 * The next dates from the calendar: the school's calendar blocks (events,
 * closures, exam weeks) and the year's exams that have not started, from
 * today on, soonest first, at most `limit`. An exam the calendar already
 * names on the same day is listed once.
 */
export function comingUp(today: string, blocks: readonly CalendarBlockLike[], exams: readonly ExamLike[], limit = 4): ComingUpItem[] {
  const items: ComingUpItem[] = []
  const seen = new Set<string>()
  const add = (item: ComingUpItem) => {
    const key = `${item.start}|${item.title.trim().toLowerCase()}`
    if (seen.has(key)) return
    seen.add(key)
    items.push(item)
  }
  for (const b of blocks) {
    const start = b.startDate.slice(0, 10)
    const end = b.endDate.slice(0, 10)
    if (end < today) continue
    // A block already under way is listed from today.
    const from = start < today ? today : start
    add({ id: `block:${b.blockId}`, title: b.blockName, start: from, ...(end > from && { end }) })
  }
  for (const e of exams) {
    const start = e.startDate?.slice(0, 10)
    if (!start || start < today || e.status === 'draft') continue
    const end = e.endDate?.slice(0, 10)
    add({ id: `exam:${e.examId}`, title: e.examName, start, ...(end && end > start && { end }) })
  }
  return items.sort((a, b) => a.start.localeCompare(b.start) || natural(a.title, b.title)).slice(0, limit)
}
