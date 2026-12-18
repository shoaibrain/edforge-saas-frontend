/**
 * What the grade map shows: every course in the school (all pages, active and
 * inactive), this year's classrooms per course, the school's grades, and
 * students per grade. The course list shares its cache with the course pages.
 */
import { useMemo } from 'react'
import { useTenantContext } from '@edforge/forms'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useAcademicYears } from '../../../hooks/useSchool'
import { useAcademicsOverview } from '../../../hooks/useAcademicsOverview'
import { courseFacts, type CourseFacts } from '../../../lib/school/curriculum'
import type { CourseResponseDto } from '@aibrains/shared-types'

interface CourseClassroom {
  sectionId: string
  title: string
  teacherName: string | null
  enrolled: number
  max: number | null
  period: string | null
}

interface CurriculumYear {
  yearId: string
  name: string
  startDate?: string
  endDate?: string
}

export interface CurriculumData {
  year: CurriculumYear | null
  facts: CourseFacts<CourseResponseDto>[]
  classroomsByCourse: ReadonlyMap<string, CourseClassroom[]>
  schoolGrades: string[]
  studentsByGrade: Readonly<Record<string, number>> | null
  archetype: string | null
  isLoading: boolean
}

export function useCurriculumData(schoolId: string): CurriculumData {
  const archetype = useTenantContext().archetype ?? null
  const { courses, isLoading: coursesLoading } = useAllSchoolCourses(schoolId)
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
  const facts = useMemo(() => courseFacts(courses, grades.isLoading ? [] : schoolGrades), [courses, schoolGrades, grades.isLoading])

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
    schoolGrades,
    studentsByGrade: overview.enrollmentByGradeLevel,
    archetype,
    isLoading: coursesLoading || grades.isLoading || yearsQuery.isLoading || (!!year && sectionsLoading),
  }
}
