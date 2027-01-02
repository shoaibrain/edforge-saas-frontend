/** The class sections a child can be admitted into, and how one is named in short. */
import type { SectionResponseDto } from '@aibrains/shared-types'
import { sectionLetter } from '../../../../lib/grade-sections'
import { requirement, type CurriculumCourse } from '../../../../lib/school/curriculum'
import { gradeName } from '../../curriculum/labels'

export function registerSections(sections: readonly SectionResponseDto[], grade: string): SectionResponseDto[] {
  return sections
    .filter((s) => s.keepsDailyRegister && s.gradeLevel === grade && s.status !== 'closed')
    .sort((a, b) => (a.sectionNumber ?? '').localeCompare(b.sectionNumber ?? '', undefined, { numeric: true }))
}

/**
 * The classes of a grade where the school has set no register section, each
 * standing as one of its sections: one per section letter, or the grade as one
 * class where its sections are numbered by subject. A teacher or room is named
 * only when the whole class shares it.
 */
export function classesWithoutRegister(all: readonly SectionResponseDto[], grade: string, chosenByStudent: (courseId: string) => boolean): SectionResponseDto[] {
  const open = all.filter((s) => s.gradeLevel === grade && s.status !== 'closed' && s.keepsDailyRegister !== false && !chosenByStudent(s.courseId ?? ''))
  if (!open.length) return []
  const letter = (s: SectionResponseDto) => sectionLetter(s.sectionNumber ?? '', grade, s.courseName ?? '')
  // One section per course under different labels is numbering by subject, not two classes.
  const bySubject = new Set(open.map((s) => s.courseId)).size === open.length && new Set(open.map(letter)).size > 1
  const groups = new Map<string, SectionResponseDto[]>()
  for (const s of open) {
    const key = bySubject ? '' : letter(s)
    groups.set(key, [...(groups.get(key) ?? []), s])
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([key, rows]) => {
      const shared = <K extends 'primaryTeacherName' | 'locationRoomNumber' | 'roomNumber'>(k: K) => (rows.every((s) => s[k] === rows[0][k]) ? rows[0][k] : undefined)
      return { ...rows[0], sectionNumber: key, primaryTeacherName: shared('primaryTeacherName'), locationRoomNumber: shared('locationRoomNumber'), roomNumber: shared('roomNumber') }
    })
}

export function classCode(s: Pick<SectionResponseDto, 'gradeLevel' | 'sectionNumber'>): string {
  return [s.gradeLevel, s.sectionNumber].filter(Boolean).join(' ')
}

/** "Grade 6 B", where the class is named in full. */
export function classTitle(s: Pick<SectionResponseDto, 'gradeLevel' | 'sectionNumber'>, t: Parameters<typeof gradeName>[1]): string {
  return [gradeName(s.gradeLevel ?? '', t), s.sectionNumber].filter(Boolean).join(' ')
}

/** Seats still open across the sections that say how many they take. */
export function openSeats(sections: readonly SectionResponseDto[]): number | null {
  const counted = sections.filter((s) => s.maxEnrollment)
  if (!counted.length) return null
  return counted.reduce((n, s) => n + Math.max(0, (s.maxEnrollment ?? 0) - (s.currentEnrollment ?? 0)), 0)
}

const CHOSEN_TYPES = new Set(['elective', 'enrichment', 'remedial', 'honors', 'ap', 'ib', 'dual_enrollment', 'vocational'])

/** A course someone picks for a student, so admitting never adds them to it. */
export function studentChooses(course: CurriculumCourse): boolean {
  return CHOSEN_TYPES.has(course.courseType ?? '') || requirement(course) === 'optional'
}

/**
 * The other classes a child joins with their register class: those of the same
 * grade that share its section letter. Where the school's class names carry no
 * letter (none shared, one register class), the grade is one class. Classes a
 * student chooses are never added for them.
 */
export function classesWith(all: readonly SectionResponseDto[], register: SectionResponseDto, chosenByStudent: (courseId: string) => boolean): SectionResponseDto[] {
  const grade = register.gradeLevel ?? ''
  const peers = all.filter((s) => s.sectionId !== register.sectionId && s.gradeLevel === grade && s.status !== 'closed' && !chosenByStudent(s.courseId ?? ''))
  const letter = (s: SectionResponseDto) => sectionLetter(s.sectionNumber ?? '', grade, s.courseName ?? '')
  const sharing = peers.filter((s) => letter(s) === letter(register))
  if (sharing.length) return sharing
  // Sections numbered by subject share no letter. One section per course, under one register, is one class.
  const oneClass = new Set([register, ...peers].map((s) => s.courseId)).size === peers.length + 1 && !peers.some((s) => s.keepsDailyRegister)
  return oneClass ? peers : []
}
