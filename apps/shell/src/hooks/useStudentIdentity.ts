/**
 * Student Identity Resolution Hook
 *
 * The student record linked to the current user. The read acts in the Student role, so the server
 * returns only the user's own record, and we take the first result.
 */

import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../lib/api'
import { retryUnlessRoleRefused, roleRequest } from '../lib/portal-role'
import { useAuthStore } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'

interface StudentProfile {
  studentId: string
  firstName: string
  lastName: string
  email: string
  gradeLevel?: string
  enrollmentStatus?: string
  schoolId: string
  [key: string]: unknown
}

interface StudentsResponse {
  items: Array<Omit<StudentProfile, 'gradeLevel'> & { currentGradeLevel?: string }>
}

export function useStudentIdentity() {
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const isStudent = !!activeSchoolId && user?.assignments?.[activeSchoolId] === 'Student'

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['student-identity', activeSchoolId],
    queryFn: async () => {
      const response = await apiGet<StudentsResponse>(
        '/academics/students',
        { schoolId: activeSchoolId, limit: 1 },
        roleRequest('Student'),
      )
      const own = response.items?.[0]
      return own ? { ...own, gradeLevel: own.currentGradeLevel as string | undefined } : null
    },
    enabled: !!activeSchoolId && isStudent,
    staleTime: 10 * 60 * 1000,
    retry: retryUnlessRoleRefused,
  })

  return {
    studentId: data?.studentId ?? null,
    studentProfile: data ?? null,
    isStudent,
    isLoading,
    error,
    refetch,
  }
}
