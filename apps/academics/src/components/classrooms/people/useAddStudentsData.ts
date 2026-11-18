import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import type { SectionResponseDto, StudentResponseDto } from '@aibrains/shared-types'
import { useCourse } from '../../../hooks/useCourses'
import { useSchoolProfile } from '../../../hooks/useSchool'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import { useAllSchoolSections, useBulkSectionRosters, useSectionRoster } from '../../../hooks/useSections'
import { getStudents } from '../../../services/academics.service'
import { isGradeInList } from '../../../lib/course-rules'
import {
  groupCandidates,
  placesByStudent,
  sameCourseClassrooms,
  sharedTimeClassrooms,
  type Candidate,
} from '../../../lib/add-students'

const PAGE = 100
const MAX_PAGES = 20

/** Every student in one grade code (all statuses), following the cursor. */
async function studentsInGrade(schoolId: string, gradeLevel: string | undefined, signal: AbortSignal): Promise<StudentResponseDto[]> {
  const out: StudentResponseDto[] = []
  let cursor: string | undefined
  for (let page = 0; page < MAX_PAGES && !signal.aborted; page++) {
    const res = await getStudents({ schoolId, gradeLevel, limit: PAGE, cursor })
    out.push(...res.items)
    if (!res.hasMore || !res.lastEvaluatedKey) break
    cursor = res.lastEvaluatedKey
  }
  return out
}

export interface AddStudentsData {
  candidates: Candidate[]
  courseGrades: string[]
  /** Students in this classroom now. */
  hereCount: number
  periodName: (periodId: string | undefined) => string
  isLoading: boolean
}

export function useAddStudentsData(section: SectionResponseDto, schoolId: string): AddStudentsData {
  const course = useCourse({ courseId: section.courseId ?? '', schoolId, enabled: !!section.courseId })
  const profile = useSchoolProfile(schoolId)
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const { sections, isLoading: sectionsLoading } = useAllSchoolSections(schoolId, section.academicYearId)
  const { days } = useSchoolDays(schoolId)
  const periods = useSchoolClassPeriods(schoolId)

  const courseGrades = useMemo(() => course.data?.gradeLevels ?? [], [course.data])
  // The school's own codes (PG, NUR) that resolve to the course's grades (ECD), plus the course's codes.
  const gradeCodes = useMemo(() => {
    if (courseGrades.length === 0) return [undefined]
    const local = (profile.data?.enabledGradeLevels ?? []).map(String).filter((g) => isGradeInList(g, courseGrades))
    return [...new Set([...courseGrades, ...local])]
  }, [courseGrades, profile.data])

  const studentQueries = useQueries({
    queries: gradeCodes.map((gradeLevel) => ({
      queryKey: ['students', 'byGrade', schoolId, gradeLevel ?? 'all'],
      queryFn: ({ signal }: { signal: AbortSignal }) => studentsInGrade(schoolId, gradeLevel, signal),
      enabled: !!schoolId && !course.isLoading && !profile.isLoading,
      staleTime: 2 * 60 * 1000,
    })),
  })

  const sameCourse = useMemo(() => sameCourseClassrooms(section, sections), [section, sections])
  const sharedTime = useMemo(() => sharedTimeClassrooms(section, sections, days), [section, sections, days])
  const relatedIds = useMemo(
    () => [...new Set([...sameCourse.map((s) => s.sectionId), ...sharedTime.map((x) => x.section.sectionId)])],
    [sameCourse, sharedTime],
  )
  const rosterQueries = useBulkSectionRosters(relatedIds, schoolId)
  const rostersKey = rosterQueries.map((q) => q.dataUpdatedAt).join(',')
  const studentsKey = studentQueries.map((q) => q.dataUpdatedAt).join(',')

  const candidates = useMemo(() => {
    const idsOf = (sectionId: string) => {
      const i = relatedIds.indexOf(sectionId)
      return (rosterQueries[i]?.data?.students ?? []).map((s) => s.studentId)
    }
    return groupCandidates({
      students: studentQueries.flatMap((q) => q.data ?? []),
      courseGrades,
      hereIds: new Set((roster.data?.students ?? []).map((s) => s.studentId)),
      sameCourse: placesByStudent(sameCourse.map((s) => ({ section: s, studentIds: idsOf(s.sectionId) }))),
      busy: placesByStudent(sharedTime.map((x) => ({ section: x.section, studentIds: idsOf(x.section.sectionId), periodId: x.periodId }))),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentsKey, rostersKey, courseGrades, roster.data, sameCourse, sharedTime, relatedIds])

  const periodNames = useMemo(
    () => new Map((periods.data?.items ?? []).map((p) => [p.periodId, p.classPeriodName])),
    [periods.data],
  )

  return {
    candidates,
    courseGrades,
    hereCount: roster.data?.students?.length ?? section.currentEnrollment ?? 0,
    periodName: (id) => (id ? periodNames.get(id) ?? '' : ''),
    isLoading:
      course.isLoading ||
      roster.isLoading ||
      sectionsLoading ||
      studentQueries.some((q) => q.isLoading) ||
      rosterQueries.some((q) => q.isLoading),
  }
}
