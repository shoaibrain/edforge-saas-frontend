/**
 * The queue answers with student ids only, so each child's name and class come
 * from the student record, read once per child and kept (the same child is on
 * many rows). A name that can't be read yet shows as a skeleton, never an id.
 */
import { useQueries } from '@tanstack/react-query'
import { apiGet } from '../../lib/api'

export interface LeaveStudent {
  studentId: string
  firstName: string
  lastName: string
  gradeLevel?: string
  classSection?: string
}

export function useStudentNames(schoolId: string, studentIds: readonly string[]) {
  const unique = [...new Set(studentIds)]
  const results = useQueries({
    queries: unique.map((id) => ({
      queryKey: ['student-leave', 'student', schoolId, id],
      queryFn: async (): Promise<LeaveStudent> => {
        const s = await apiGet<{ studentId: string; firstName: string; lastName: string; currentGradeLevel?: string; classSection?: string }>(
          `/academics/students/${encodeURIComponent(id)}`,
          { schoolId, include: 'classSection' },
          { meta: { roleContext: 'Staff', gracefulDegradation: true } },
        )
        return { studentId: s.studentId ?? id, firstName: s.firstName, lastName: s.lastName, gradeLevel: s.currentGradeLevel, classSection: s.classSection }
      },
      staleTime: 10 * 60 * 1000,
    })),
  })
  const byId = new Map<string, LeaveStudent>()
  unique.forEach((id, i) => {
    const d = results[i]?.data
    if (d) byId.set(id, d)
  })
  return byId
}

/** "Grade 7 A": the grade with its class letter, in the school's own words. */
export function classOf(s: LeaveStudent | undefined, gradeWord: string): string {
  if (!s?.gradeLevel) return ''
  return `${gradeWord} ${s.gradeLevel}${s.classSection ? ` ${s.classSection}` : ''}`
}
