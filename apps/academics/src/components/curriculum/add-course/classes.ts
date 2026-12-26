/**
 * The classes Add a course makes: one per class letter a grade already has, for
 * each grade with a teacher named, after the course and its term offerings
 * (edforge#2693). The save keeps what it has done, so Try again resumes.
 */
import { readApiError } from '@edforge/api-client/errors'
import type { AcademicSessionListResponseDto, CourseOfferingResponseDto, CreateCourseDto, SectionResponseDto } from '@aibrains/shared-types'
import { apiGet, apiPost } from '../../../lib/api'
import { createCourse, createSection, getCourse } from '../../../services/academics.service'

export interface PlannedClass {
  grade: string
  sectionNumber: string
  /** How the page names it, for example "9 A". */
  label: string
  teacherId?: string
}

/** A grade's class letters, read from the year's classes; "A" for a grade with none. */
export function lettersOf(sections: readonly Pick<SectionResponseDto, 'gradeLevel' | 'sectionNumber'>[], grade: string): string[] {
  const found = new Set<string>()
  for (const s of sections) {
    if (s.gradeLevel !== grade) continue
    const rest = s.sectionNumber.toUpperCase().replace(grade.toUpperCase(), '').replace(/[\s-]/g, '')
    if (/^[A-Z]$/.test(rest)) found.add(rest)
  }
  return found.size ? [...found].sort() : ['A']
}

export function planClasses(sections: Parameters<typeof lettersOf>[0], grades: readonly string[]): PlannedClass[] {
  return grades.flatMap((grade) => lettersOf(sections, grade).map((letter) => ({ grade, sectionNumber: `${grade}${letter}`, label: `${grade} ${letter}` })))
}

export interface AddCourseInput {
  course: CreateCourseDto
  academicYearId?: string
  classes: PlannedClass[]
}

export interface Progress {
  courseId?: string
  /** A create whose answer was lost: the course it may have left is this page's own. */
  unanswered?: string
  offerings: Map<string, string>
  offered?: boolean
  made: Set<string>
}

export const newProgress = (): Progress => ({ offerings: new Map(), made: new Set() })

async function courseFor(course: CreateCourseDto, progress: Progress): Promise<string> {
  if (progress.courseId) return progress.courseId
  const own = `${course.courseCode}\n${course.courseName}`
  try {
    return (await createCourse(course)).courseId
  } catch (error) {
    const { status, code, payload } = readApiError(error)
    const existing = (payload.meta as { existingCourseId?: unknown } | undefined)?.existingCourseId
    if (code === 'COURSE_CODE_TAKEN' && progress.unanswered === own && typeof existing === 'string') {
      if ((await getCourse(existing, course.schoolId)).courseName === course.courseName) return existing
    }
    if (status === undefined || status >= 500) progress.unanswered = own
    throw error
  }
}

export async function addCourse({ course, academicYearId, classes }: AddCourseInput, progress: Progress): Promise<void> {
  const courseId = (progress.courseId = await courseFor(course, progress))
  if (!academicYearId) return
  const { schoolId } = course

  if (!progress.offered) {
    const sessions = await apiGet<AcademicSessionListResponseDto>(`/schools/${schoolId}/academic-sessions`, { academicYearId })
    for (const { academicSessionId } of sessions.items) {
      if (progress.offerings.has(academicSessionId)) continue
      try {
        const made = await apiPost<CourseOfferingResponseDto>('/academics/course-offerings', { courseId, academicSessionId, schoolId })
        progress.offerings.set(academicSessionId, made.courseOfferingId)
      } catch (error) {
        if (readApiError(error).status !== 409) throw error
      }
    }
    progress.offered = true
  }

  const courseOfferingId = progress.offerings.values().next().value
  for (const planned of classes) {
    if (!planned.teacherId || progress.made.has(planned.sectionNumber)) continue
    try {
      await createSection({
        courseId,
        schoolId,
        academicYearId,
        sectionNumber: planned.sectionNumber,
        gradeLevel: planned.grade,
        primaryTeacherId: planned.teacherId,
        maxEnrollment: 40,
        ...(courseOfferingId && { courseOfferingId }),
      } as Parameters<typeof createSection>[0])
    } catch (error) {
      if (readApiError(error).code !== 'SECTION_IDENTIFIER_TAKEN') throw error
    }
    progress.made.add(planned.sectionNumber)
  }
}
