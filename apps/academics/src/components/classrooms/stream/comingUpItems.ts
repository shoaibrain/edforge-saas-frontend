/**
 * What is dated and ahead for one class: homework falling due, its grade's
 * exams, days with no school and parent meetings. Pure: the hook reads and
 * words them, this picks and orders.
 */

const NO_SCHOOL = new Set(['holiday', 'break', 'non_instructional_day', 'student_holiday', 'weather_day', 'conference_day', 'teacher_only', 'in_service'])
export const AHEAD_DAYS = 28
const SHOWN = 3

export interface Dated {
  id: string
  date: string
  kind: 'homework' | 'exam' | 'noSchool' | 'meeting'
  title: string
  /** The id the row opens, when it opens something. */
  open?: string
}

export interface ComingSources {
  homework: readonly { postId: string; title: string; due?: string }[]
  exams: readonly { examId: string; examName: string; startDate?: string; gradeLevels?: readonly string[] }[]
  events: readonly { eventKey: string; eventType: string; description?: string; isAllDay?: boolean; date: string; gradeLevelScope?: readonly string[] }[]
  meetings: readonly { ptmId: string; title: string; date: string; status: string; gradeLevels?: readonly string[]; sectionIds?: readonly string[] }[]
}

export function classComingUp(sources: ComingSources, { today, to, grade, sectionIds }: { today: string; to: string; grade?: string; sectionIds: readonly string[] }) {
  const ahead = (date?: string): date is string => !!date && date >= today && date <= to
  const forGrade = (grades?: readonly string[]) => !grades?.length || (!!grade && grades.includes(grade))
  const noSchool = new Map<string, Dated>()
  // A break is one row, on its first day.
  for (const e of [...sources.events].sort((a, b) => a.date.localeCompare(b.date))) {
    const name = `${e.eventType}|${e.description ?? ''}`
    // An afternoon of parent meetings on a conference day leaves the school day standing.
    if (NO_SCHOOL.has(e.eventType) && e.isAllDay !== false && ahead(e.date) && forGrade(e.gradeLevelScope) && !noSchool.has(name)) {
      noSchool.set(name, { id: `${e.date}-${e.eventKey}`, date: e.date, kind: 'noSchool', title: e.description ?? '' })
    }
  }
  const all: Dated[] = [
    ...sources.meetings
      .filter((m) => m.status !== 'draft' && ahead(m.date) && forGrade(m.gradeLevels) && (!m.sectionIds?.length || m.sectionIds.some((id) => sectionIds.includes(id))))
      .map((m) => ({ id: m.ptmId, date: m.date, kind: 'meeting' as const, title: m.title, open: m.ptmId })),
    ...sources.homework.filter((h) => ahead(h.due)).map((h) => ({ id: h.postId, date: h.due!, kind: 'homework' as const, title: h.title, open: h.postId })),
    ...sources.exams
      .filter((x) => ahead(x.startDate) && !!grade && (x.gradeLevels ?? []).includes(grade))
      .map((x) => ({ id: x.examId, date: x.startDate!, kind: 'exam' as const, title: x.examName, open: x.examId })),
    ...noSchool.values(),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
  const shown = all.slice(0, SHOWN)
  return { shown, later: all.slice(SHOWN).filter((d) => d.kind === 'noSchool') }
}

/** Two or more teachers, every time with a place, and no place shared between teachers. */
export function ownRooms(slots: readonly { teacherUserId: string; location?: string }[]): boolean {
  const rooms = new Map<string, string>()
  for (const s of slots) {
    if (!s.location || (rooms.get(s.location) ?? s.teacherUserId) !== s.teacherUserId) return false
    rooms.set(s.location, s.teacherUserId)
  }
  return new Set(rooms.values()).size > 1
}
