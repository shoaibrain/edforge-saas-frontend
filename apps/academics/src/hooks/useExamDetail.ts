/**
 * The figures one exam's pages share (plan §5.3.3): its papers, the courses
 * behind them, students sitting (enrolment summary by grade, needs
 * enrollment:view, R29), every saved score read once (R3), and per-paper
 * progress with expected = students in (course grades ∩ exam grades).
 */
import { useContext, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { CourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { ABACContext, usePermission } from '@edforge/abac'
import type { Read } from '@edforge/ui'
import { useExamCourses } from './useExamCourses'
import { useExamScoresAll } from './useExamScores'
import { useEnrollmentSummary } from './useEnrollments'
import { useAllSchoolCourses } from './useCourses'
import { useAllSchoolSections } from './useSections'
import { getOwnStaffId } from '../services/staff.service'
import { gradeFit } from '../lib/exams/papers'
import { subjectProgress, type SubjectProgress } from '../lib/exams/marks'

export interface PaperProgress extends SubjectProgress {
  examCourseId: string
  courseId: string
  name: string
  partial: boolean
}

export function useExamDetail(exam: ExamResponseDto | undefined, schoolId: string, canView: boolean) {
  const examId = exam?.examId ?? ''
  const papersQuery = useExamCourses(examId, schoolId, canView && !!exam)
  const papers = useMemo(() => papersQuery.data?.items ?? [], [papersQuery.data])
  const coursesQuery = useAllSchoolCourses(schoolId, {}, canView && !!exam)
  const courseKey = coursesQuery.courses.map((c) => c.courseId).join(',')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the hook rebuilds its array every render
  const courses = useMemo(() => coursesQuery.courses as unknown as CourseResponseDto[], [courseKey])
  const canEnrol = usePermission('view', 'enrollment', schoolId)
  const summary = useEnrollmentSummary({ schoolId, yearId: exam?.academicYearId ?? '', enabled: canEnrol && !!exam })
  const marking = !!exam && exam.status !== 'draft'
  const scores = useExamScoresAll(examId, schoolId, canView && marking)

  const grades = useMemo(() => exam?.gradeLevels ?? [], [exam?.gradeLevels])
  const byGrade = summary.data?.byGradeLevel as Record<string, number> | undefined
  const students = byGrade && grades.length ? grades.reduce((n, g) => n + (byGrade[g] ?? 0), 0) : null

  const progress = useMemo<PaperProgress[]>(
    () =>
      papers.map((p) => {
        const course = courses.find((c) => c.courseId === p.courseId)
        const cg = course?.gradeLevels ?? grades
        const sitting = grades.filter((g) => cg.includes(g))
        const expected = byGrade ? sitting.reduce((n, g) => n + (byGrade[g] ?? 0), 0) : null
        return {
          examCourseId: p.examCourseId,
          courseId: p.courseId,
          name: p.courseName ?? course?.courseName ?? p.courseCode ?? '—',
          partial: !!course && gradeFit(course.gradeLevels, grades) === 'partial',
          ...subjectProgress(scores.data?.byPaper.get(p.examCourseId), expected),
        }
      }),
    [papers, courses, grades, byGrade, scores.data],
  )
  const marked = progress.reduce((n, p) => n + p.marked, 0)
  const expected = progress.every((p) => p.expected !== null) && progress.length ? progress.reduce((n, p) => n + (p.expected ?? 0), 0) : null
  const pct = expected ? Math.min(100, Math.round((marked / expected) * 100)) : null

  const reads: Read[] = [
    papersQuery,
    { data: coursesQuery.isError && !courses.length ? undefined : courses, isError: coursesQuery.isError, error: null, refetch: coursesQuery.retry },
    ...(marking ? [scores] : []),
  ]

  return { reads, papers, papersLoading: papersQuery.isLoading, courses, canEnrol, byGrade, students, scores, progress, marked, expected, pct }
}

export type ExamDetailData = ReturnType<typeof useExamDetail>

/**
 * Course ids the signed-in teacher teaches in the exam's grades, or null when
 * they may enter marks for every paper (principal, coordinator, admin).
 * Cosmetic until B1: the server does not scope mark writes by section yet.
 */
export function useMyExamCourseIds(exam: ExamResponseDto | undefined, schoolId: string, scoped: boolean): { ids: ReadonlySet<string> | null; reads: Read[] } {
  const userId = useContext(ABACContext)?.user?.id
  const own = useQuery({ queryKey: ['own-staff-id', userId], queryFn: () => getOwnStaffId(userId as string), enabled: scoped && !!userId, staleTime: 10 * 60 * 1000 })
  const { sections, isError, error, retry } = useAllSchoolSections(schoolId, scoped ? exam?.academicYearId : undefined)
  const ids = useMemo(() => {
    if (!scoped) return null
    const staffId = own.data
    if (!staffId) return new Set<string>()
    return new Set(sections.filter((s) => s.primaryTeacherId === staffId || (s.coTeacherIds ?? []).includes(staffId)).map((s) => s.courseId).filter((id): id is string => !!id))
  }, [scoped, own.data, sections])
  const reads: Read[] = scoped ? [own, { data: isError && !sections.length ? undefined : sections, isError, error, refetch: retry }] : []
  return { ids, reads }
}
