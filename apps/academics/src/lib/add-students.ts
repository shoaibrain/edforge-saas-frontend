/**
 * Who can join a classroom, as the server answers it
 * (`GET /sections/{id}/eligible-students`): the year's students in the
 * course's grades who are not in it yet, each with the enroll's own reason
 * when they can't. Students outside the course's grades are not listed.
 *
 * - Can join: eligible.
 * - Check first: in another classroom of this course (a move), or in a
 *   classroom that meets at the same time (busy).
 * - Can't join: not active at the school, or not enrolled for the year.
 */
import { overlaps, type SectionLike } from './classroom-rules'
import { classroomName } from './people-insights'
import type { SectionEligibleStudent } from '../types/wave1'

/** A classroom the student is already in, as the reason they need a check. */
export interface OtherPlace {
  sectionId: string
  label: string
  teacherName?: string
  /** The class period both classrooms meet at, for a busy student. */
  periodId?: string
}

export type CandidateReason = 'sameCourse' | 'busy' | 'inactive' | 'notEnrolled' | 'withdrawn' | 'graduated' | 'transferred' | 'suspended'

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

/** Enrollment statuses with their own words; any other refusal for the year reads as not enrolled. */
const ENDED = new Set<CandidateReason>(['withdrawn', 'graduated', 'transferred', 'suspended'])

export function candidatesFrom(
  items: readonly SectionEligibleStudent[],
  placeOf: (sectionId: string) => Omit<OtherPlace, 'sectionId' | 'periodId'> | undefined,
): Candidate[] {
  return items
    .map((s): Candidate => {
      const base = {
        studentId: s.studentId,
        name: s.studentName?.trim() || s.studentNumber || s.studentId,
        number: s.studentNumber ?? '',
        grade: s.currentGradeLevel ?? '',
      }
      if (s.eligible) return { ...base, group: 'ready' }
      const other = s.meta?.sectionId
      const place: OtherPlace | undefined = other
        ? { sectionId: other, label: '', ...placeOf(other), periodId: s.meta?.classPeriodId }
        : undefined
      switch (s.reason) {
        case 'SECTION_COURSE_ALREADY_TAKEN':
          return { ...base, group: 'check', reason: 'sameCourse', place }
        case 'SECTION_STUDENT_CLASH':
          return { ...base, group: 'check', reason: 'busy', place }
        case 'STUDENT_NOT_ENROLLED_FOR_YEAR': {
          const status = s.enrollmentStatus as CandidateReason
          return { ...base, group: 'cant', reason: ENDED.has(status) ? status : 'notEnrolled' }
        }
        default:
          return { ...base, group: 'cant', reason: 'inactive' }
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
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
