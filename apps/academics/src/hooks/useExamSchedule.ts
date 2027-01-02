/** An exam's schedule before it is scored: its papers, the grades that sit each and the classes in them. */
import { useMemo } from 'react'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { useExamCourses } from './useExamCourses'
import { useAllSchoolCourses } from './useCourses'
import { useAllSchoolSections } from './useSections'
import type { ExamStageRead } from './useExamStage'
import { examDays } from '../lib/exams/schedule'

export function useExamSchedule(examId: string, read: ExamStageRead) {
  const { exam, ctx } = read
  const papers = useExamCourses(examId, ctx.schoolId, ctx.perms.view && !!exam)
  const courses = useAllSchoolCourses(ctx.schoolId, {}, ctx.perms.view && !!exam)
  const sections = useAllSchoolSections(ctx.schoolId, ctx.perms.view ? exam?.academicYearId : undefined)

  const list = courses.courses as unknown as CourseResponseDto[]
  const courseGrades = new Map(list.map((c) => [c.courseId, c.gradeLevels ?? []]))
  const items = papers.data?.items
  const days = useMemo(
    () => examDays(items ?? [], courseGrades, exam?.gradeLevels ?? [], ctx.gradeOrder),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the courses hook rebuilds its array every render
    [items, list.length, exam?.gradeLevels, ctx.gradeOrder.join()],
  )
  const grades = exam?.gradeLevels ?? []
  const classes = sections.isLoading || sections.isError ? 0 : sections.sections.filter((s) => s.keepsDailyRegister && grades.includes(s.gradeLevel ?? '')).length

  return {
    papers: items ?? [],
    days,
    classes,
    courseGrades,
    courses: list,
    /** When the papers were last read. */
    readAt: papers.dataUpdatedAt,
    loading: papers.isLoading || courses.isLoading,
    failed: papers.isError || courses.isError,
    reload: () => {
      void papers.refetch()
      courses.retry()
      sections.retry()
    },
  }
}
