/**
 * Everything the Curriculum tabs show: every course in the school (all pages,
 * active and inactive) with the server's count of them, this year's use per
 * course (GET /courses/usage), this year's classrooms per course, the
 * school's grades, and students per grade. The course list shares its cache
 * with the course pages.
 */
import { useMemo } from 'react'
import { useTenantContext } from '@edforge/forms'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useCourseUsage } from '../../../hooks/useCourseRules'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useAcademicYears } from '../../../hooks/useSchool'
import { useAcademicsOverview } from '../../../hooks/useAcademicsOverview'
import { courseFacts, type CourseFacts } from '../../../lib/school/curriculum'
import type { CourseResponseDto } from '@aibrains/shared-types'

export interface CourseUsage {
  classrooms: number
  students: number
}

export interface CourseClassroom {
  sectionId: string
  title: string
  teacherName: string | null
  enrolled: number
  max: number | null
  period: string | null
}

export interface CurriculumYear {
  yearId: string
  name: string
  startDate?: string
  endDate?: string
}

export interface CurriculumData {
  year: CurriculumYear | null
  facts: CourseFacts<CourseResponseDto>[]
  /** The server's count of the school's courses; more than `facts` holds means some pages didn't load. */
  total: number | undefined
  /** This year's use per course; null while it loads or when it failed. */
  usage: ReadonlyMap<string, CourseUsage> | null
  usageFailed: boolean
  retryUsage: () => void
  /** The courses read failed: the list cannot say whether there are none. */
  coursesFailed: boolean
  retryCourses: () => void
  classroomsByCourse: ReadonlyMap<string, CourseClassroom[]>
  schoolGrades: string[]
  gradeLabels: ReadonlyMap<string, string>
  studentsByGrade: Readonly<Record<string, number>> | null
  archetype: string | null
  isLoading: boolean
}

export function useCurriculumData(schoolId: string): CurriculumData {
  const archetype = useTenantContext().archetype ?? null
  const { courses, total, isLoading: coursesLoading, isError: coursesFailed, retry: retryCourses } = useAllSchoolCourses(schoolId)
  const grades = useSchoolEnabledGradeOptions(schoolId)

  const yearsQuery = useAcademicYears(schoolId)
  const year = useMemo<CurriculumYear | null>(() => {
    const years = [...(yearsQuery.data ?? [])].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))
    const pick = years.find((y) => y.isCurrent) ?? years[0]
    return pick ? { yearId: pick.yearId, name: pick.name, startDate: pick.startDate, endDate: pick.endDate } : null
  }, [yearsQuery.data])

  const { sections, isLoading: sectionsLoading } = useAllSchoolSections(schoolId, year?.yearId)
  const overview = useAcademicsOverview(schoolId, year?.yearId)

  const schoolGrades = useMemo(() => grades.options.map((o) => o.value), [grades.options])
  const gradeLabels = useMemo(() => new Map(grades.options.map((o) => [o.value, o.label])), [grades.options])
  const facts = useMemo(() => courseFacts(courses, grades.isLoading ? [] : schoolGrades), [courses, schoolGrades, grades.isLoading])

  const usageQuery = useCourseUsage(schoolId, year?.yearId)
  const usage = useMemo<ReadonlyMap<string, CourseUsage> | null>(() => {
    if (!year && !yearsQuery.isLoading) return new Map()
    if (!usageQuery.data) return null
    return new Map(usageQuery.data.items.map((i) => [i.courseId, { classrooms: i.activeSectionCount, students: i.enrolledStudentCount }]))
  }, [year, yearsQuery.isLoading, usageQuery.data])

  const classroomsByCourse = useMemo(() => {
    const map = new Map<string, CourseClassroom[]>()
    for (const s of sections) {
      if (!s.courseId) continue
      const list = map.get(s.courseId) ?? []
      list.push({
        sectionId: s.sectionId,
        title: s.sectionName || `${s.courseName || s.courseCode || ''} ${s.sectionNumber ?? ''}`.trim(),
        teacherName: s.primaryTeacherName || null,
        enrolled: s.currentEnrollment ?? 0,
        max: s.maxEnrollment ?? null,
        period: s.periodName ?? null,
      })
      map.set(s.courseId, list)
    }
    return map
  }, [sections])

  return {
    year,
    classroomsByCourse,
    facts,
    total,
    usage,
    usageFailed: usageQuery.isError,
    retryUsage: () => void usageQuery.refetch(),
    coursesFailed,
    retryCourses,
    schoolGrades,
    gradeLabels,
    studentsByGrade: overview.enrollmentByGradeLevel,
    archetype,
    isLoading: coursesLoading || grades.isLoading || yearsQuery.isLoading || (!!year && sectionsLoading),
  }
}
