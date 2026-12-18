/**
 * The answers list carries student ids only, so each child's name and class
 * come from the student record, read once per child and kept. A name that
 * can't be read yet is a skeleton, never an id.
 */
import { useQueries } from '@tanstack/react-query'
import { apiGet } from '../../lib/api'

export interface FormStudent {
  studentId: string
  firstName: string
  lastName: string
  gradeLevel?: string
  classSection?: string
}

export function useFormStudents(schoolId: string, studentIds: readonly string[]) {
  const unique = [...new Set(studentIds)]
  const results = useQueries({
    queries: unique.map((id) => ({
      queryKey: ['guardian-forms', 'student', schoolId, id],
      queryFn: async (): Promise<FormStudent> => {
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
  const byId = new Map<string, FormStudent>()
  unique.forEach((id, i) => {
    const d = results[i]?.data
    if (d) byId.set(id, d)
  })
  return byId
}

export const fullName = (s: FormStudent | undefined) => (s ? `${s.firstName} ${s.lastName}` : '')
export const classLine = (s: FormStudent | undefined, gradeWord: string) => (s?.gradeLevel ? `${gradeWord} ${s.gradeLevel}${s.classSection ? ` ${s.classSection}` : ''}` : '')
