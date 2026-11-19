/**
 * Who can join a classroom, worked out in the browser from data the page
 * already loads, until the server answers it (shoaibrain/edforge#1246,
 * items 1 and 8). Students outside the course's grades are not listed.
 *
 * - Can join: active, not here, not in another classroom of this course this
 *   year, and free at this classroom's periods.
 * - Check first: in another classroom of this course (a move), or in a
 *   classroom that meets at one of this classroom's periods (busy).
 * - Can't join: not active at the school (admission pending, withdrawn, ...).
 */
import { isGradeInList } from './course-rules'
import { meetingsOf, overlaps, type SectionLike } from './classroom-rules'
import { classroomName } from './people-insights'

export interface CandidateStudent {
  studentId: string
  fullName?: string
  firstName?: string
  lastName?: string
  studentNumber?: string
  currentGradeLevel?: string
  status?: string
}

/** A classroom the student is already in, as the reason they need a check. */
export interface OtherPlace {
  sectionId: string
  label: string
  teacherName?: string
  /** The class period both classrooms meet at, for a busy student. */
  periodId?: string
}

export type CandidateReason = 'sameCourse' | 'busy' | 'pending' | 'inactive' | 'withdrawn' | 'graduated' | 'transferred' | 'suspended'

export interface Candidate {
  studentId: string
  name: string
  number: string
  grade: string
  group: 'ready' | 'check' | 'cant'
  reason?: CandidateReason
  place?: OtherPlace
}

type Classroom = SectionLike & { sectionName?: string; primaryTeacherName?: string }

const live = (s: SectionLike) => s.isActive !== false

export function classroomTitle(s: Pick<Classroom, 'sectionName' | 'sectionNumber' | 'courseName'>): string {
  return s.sectionName?.trim() || classroomName(s.courseName, s.sectionNumber)
}

/** Other live classrooms of the same course running at the same time of year. */
export function sameCourseClassrooms<S extends Classroom>(section: SectionLike, sections: readonly S[]): S[] {
  if (!section.courseId) return []
  return sections.filter((s) => live(s) && s.sectionId !== section.sectionId && s.courseId === section.courseId && overlaps(s, section))
}

/** Other live classrooms that meet at one of this classroom's periods, with the first shared period. */
export function sharedTimeClassrooms<S extends Classroom>(
  section: SectionLike,
  sections: readonly S[],
  schoolDays: readonly string[],
): Array<{ section: S; periodId: string }> {
  const mine = new Set(meetingsOf(section, schoolDays).map((m) => `${m.dayId}|${m.periodId}`))
  if (mine.size === 0) return []
  const out: Array<{ section: S; periodId: string }> = []
  for (const s of sections) {
    if (!live(s) || s.sectionId === section.sectionId || s.courseId === section.courseId || !overlaps(s, section)) continue
    const shared = meetingsOf(s, schoolDays).find((m) => mine.has(`${m.dayId}|${m.periodId}`))
    if (shared) out.push({ section: s, periodId: shared.periodId })
  }
  return out
}

/** Index the related classrooms' rosters by student. */
export function placesByStudent(
  rosters: ReadonlyArray<{ section: Classroom; studentIds: readonly string[]; periodId?: string }>,
): Map<string, OtherPlace> {
  const out = new Map<string, OtherPlace>()
  for (const r of rosters) {
    const place: OtherPlace = { sectionId: r.section.sectionId, label: classroomTitle(r.section), teacherName: r.section.primaryTeacherName, periodId: r.periodId }
    for (const id of r.studentIds) if (!out.has(id)) out.set(id, place)
  }
  return out
}

function displayName(s: CandidateStudent): string {
  return s.fullName?.trim() || [s.firstName, s.lastName].filter(Boolean).join(' ').trim() || s.studentNumber || s.studentId
}

const NOT_ACTIVE = new Set<CandidateReason>(['pending', 'inactive', 'withdrawn', 'graduated', 'transferred', 'suspended'])

export function groupCandidates(input: {
  students: readonly CandidateStudent[]
  /** Empty when the course has no grades: then every grade is listed. */
  courseGrades: readonly string[]
  hereIds: ReadonlySet<string>
  sameCourse: ReadonlyMap<string, OtherPlace>
  busy: ReadonlyMap<string, OtherPlace>
}): Candidate[] {
  const { students, courseGrades, hereIds, sameCourse, busy } = input
  const seen = new Set<string>()
  const out: Candidate[] = []
  for (const s of students) {
    if (seen.has(s.studentId) || hereIds.has(s.studentId)) continue
    seen.add(s.studentId)
    const grade = s.currentGradeLevel ?? ''
    if (courseGrades.length > 0 && !(grade && isGradeInList(grade, courseGrades))) continue
    const base = { studentId: s.studentId, name: displayName(s), number: s.studentNumber ?? '', grade }
    const status = (s.status ?? 'active') as CandidateReason | 'active'
    if (status !== 'active') {
      out.push({ ...base, group: 'cant', reason: NOT_ACTIVE.has(status) ? status : 'inactive' })
    } else if (sameCourse.has(s.studentId)) {
      out.push({ ...base, group: 'check', reason: 'sameCourse', place: sameCourse.get(s.studentId) })
    } else if (busy.has(s.studentId)) {
      out.push({ ...base, group: 'check', reason: 'busy', place: busy.get(s.studentId) })
    } else {
      out.push({ ...base, group: 'ready' })
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

export function matchesSearch(c: Pick<Candidate, 'name' | 'number'>, query: string): boolean {
  const q = query.trim().toLowerCase()
  return !q || c.name.toLowerCase().includes(q) || c.number.toLowerCase().includes(q)
}

/** Seats still free; unlimited when the classroom has no capacity. */
export function seatsLeft(max: number | undefined, current: number): number {
  return max && max > 0 ? Math.max(0, max - current) : Number.POSITIVE_INFINITY
}

/**
 * Select all ticks only students who can join, up to the free seats; when
 * that many are already ticked it clears them instead.
 */
export function pickAll(
  readyIds: readonly string[],
  picked: ReadonlySet<string>,
  free: number,
): { next: Set<string>; mode: 'all' | 'first' | 'clear'; count: number } {
  const room = Math.min(readyIds.length, free)
  const pickedReady = readyIds.filter((id) => picked.has(id)).length
  if (room > 0 && pickedReady >= room) return { next: new Set(), mode: 'clear', count: pickedReady }
  return { next: new Set(readyIds.slice(0, room)), mode: room < readyIds.length ? 'first' : 'all', count: room }
}
