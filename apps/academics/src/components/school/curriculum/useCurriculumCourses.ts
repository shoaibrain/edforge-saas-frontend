/**
 * The reads behind Curriculum (AC-14): every course in the school, the
 * current year, and the year's sections, which name each course's teacher
 * and each grade's classes. The course and section reads share their cache
 * with the course pages and Classes.
 */
import { useMemo } from 'react'
import { useOnlineStatus } from '@edforge/ui'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useAcademicYears } from '../../../hooks/useSchool'
import { buildCurriculum, type Curriculum } from './courses-model'

export interface CurriculumCourses {
  schoolId: string
  year: { yearId: string; name: string; startDate?: string; endDate?: string } | null
  curriculum: Curriculum
  loading: boolean
  /** The courses could not be read and none are on hand. */
  failed: boolean
  retry: () => void
  /** The year's sections could not be read: who teaches what is unknown. */
  teachersFailed: boolean
  retryTeachers: () => void
  /** When the courses on hand were read, for the offline line. */
  readAt: number
}

export function useCurriculumCourses(schoolId: string): CurriculumCourses {
  const online = useOnlineStatus()
  const courses = useAllSchoolCourses(schoolId)
  const years = useAcademicYears(schoolId)
  const year = useMemo(() => {
    const list = [...(years.data ?? [])].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))
    const pick = list.find((y) => y.isCurrent) ?? list[0]
    return pick ? { yearId: pick.yearId, name: pick.name, startDate: pick.startDate, endDate: pick.endDate } : null
  }, [years.data])
  const sections = useAllSchoolSections(schoolId, year?.yearId)
  const curriculum = useMemo(() => buildCurriculum(courses.courses, sections.sections), [courses.courses, sections.sections])

  // Offline before the first answer, the read waits: say it could not load rather than that there are no courses.
  const unread = courses.updatedAt === 0 && !courses.isError
  return {
    schoolId,
    year,
    curriculum,
    loading: (unread && online) || courses.isLoading || years.isLoading || (!!year && sections.isLoading && !sections.isError),
    failed: (courses.isError || (unread && !online)) && courses.courses.length === 0,
    retry: courses.retry,
    teachersFailed: sections.isError,
    retryTeachers: sections.retry,
    readAt: courses.updatedAt,
  }
}
