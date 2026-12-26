/** The two reads under Coming up that the record's own reads do not hold. A read the server refuses adds nothing; one that fails is told. */
import { useQueries } from '@tanstack/react-query'
import { isRefusal } from '@edforge/api-client/errors'
import { useStudentSections } from '../../../hooks/useSections'
import { classworkKeys } from '../../../hooks/useClasswork'
import { useExamCoursesFor } from '../../../hooks/useExamCourses'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { getClassworkItems } from '../../../services/academics.service'

/** The next homework this student has due, over every classroom they sit in. */
export function useHomeworkDue(studentId: string, schoolId: string, academicYearId: string, today: string, enabled: boolean) {
  const { data: sections, error } = useStudentSections({ studentId, schoolId, academicYearId, enabled })
  return useQueries({
    queries: (enabled && Array.isArray(sections) ? sections : []).map((s) => ({
      queryKey: classworkKeys.section(s.sectionId),
      queryFn: () => getClassworkItems(s.sectionId, schoolId),
      staleTime: 2 * 60 * 1000,
    })),
    combine: (results) => ({
      failed: enabled && [error, ...results.map((r) => r.error)].some((e) => !!e && !isRefusal(e)),
      items: results
        .flatMap((r) => (r.data?.items ?? []))
        .filter((i) => i.status === 'published' && i.type !== 'material' && !!i.dueDate && i.dueDate.slice(0, 10) >= today)
        .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
        .slice(0, 1)
        .map((i) => {
          const s = sections?.find((x) => x.sectionId === i.sectionId)
          return { itemId: i.itemId, sectionId: i.sectionId, title: i.title, about: i.topicName ?? s?.courseName ?? s?.sectionName, dueDate: i.dueDate!.slice(0, 10) }
        }),
    }),
  })
}

/** How many of each exam's papers this student's grade sits. An exam it cannot count is left out. */
export function useGradePapers(examIds: readonly string[], schoolId: string, gradeLevel: string, enabled: boolean) {
  const on = enabled && examIds.length > 0 && !!gradeLevel
  const papers = useExamCoursesFor(examIds, schoolId, on)
  const courses = useAllSchoolCourses(schoolId, { gradeLevel: gradeLevel as never }, on)
  const ofGrade = new Set(courses.isLoading || courses.isError ? [] : courses.courses.map((c) => c.courseId))
  return (examId: string) => papers.byExam.get(examId)?.filter((p) => ofGrade.has(p.courseId)).length || undefined
}
