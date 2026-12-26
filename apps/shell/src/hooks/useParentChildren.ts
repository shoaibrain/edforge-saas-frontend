/**
 * Parent Children Resolution Hook
 *
 * The children linked to the current user as a guardian. The read acts in the Parent role, so a
 * person who is also staff at the school gets their own children, not their classes.
 */

import { useQuery } from '@tanstack/react-query'
import type { StudentListResponseDto } from '@aibrains/shared-types'
import { apiGet } from '../lib/api'
import { retryUnlessRoleRefused, roleRequest } from '../lib/portal-role'
import { useAuthStore } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'

export interface ChildProfile {
  studentId: string
  firstName: string
  lastName: string
  email: string
  gradeLevel?: string
  enrollmentStatus?: string
  schoolId: string
  [key: string]: unknown
}

export function useParentChildren() {
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  // A teacher who is also a parent has Parent among their school roles, not as the primary role.
  const isParent =
    !!activeSchoolId &&
    (user?.assignments?.[activeSchoolId] === 'Parent' || !!user?.schoolRoles?.[activeSchoolId]?.includes('Parent'))

  const { data, isLoading, isPaused, error, refetch } = useQuery({
    queryKey: ['parent-children', activeSchoolId],
    queryFn: async () => {
      const response = await apiGet<StudentListResponseDto>(
        '/academics/students',
        { schoolId: activeSchoolId, limit: 50 },
        roleRequest('Parent'),
      )
      // The list sends the grade as `currentGradeLevel`, and no email; nothing here reads one.
      return (response.items ?? []).map((child): ChildProfile => ({ email: '', ...child, gradeLevel: child.currentGradeLevel }))
    },
    enabled: !!activeSchoolId && isParent,
    staleTime: 10 * 60 * 1000,
    retry: retryUnlessRoleRefused,
  })

  return {
    children: data ?? [],
    isParent,
    // Offline with nothing read, the query waits: "no children" isn't known yet.
    isLoading: isLoading || (isPaused && data === undefined),
    error,
    refetch,
  }
}
