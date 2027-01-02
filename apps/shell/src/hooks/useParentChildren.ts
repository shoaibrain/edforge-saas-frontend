/**
 * Parent Children Resolution Hook
 *
 * The children linked to the current user as a guardian. The read acts in the Parent role, so a
 * person who is also staff at the school gets their own children, not their classes.
 */

import { useQuery } from '@tanstack/react-query'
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

/** Whether the signed-in person holds the Parent role at the active school. Reads nothing. */
export function useIsParent() {
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  // A teacher who is also a parent has Parent among their school roles, not as the primary role.
  return (
    !!activeSchoolId &&
    (user?.assignments?.[activeSchoolId] === 'Parent' || !!user?.schoolRoles?.[activeSchoolId]?.includes('Parent'))
  )
}

export function useParentChildren() {
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const isParent = useIsParent()

  const { data, isLoading, isPaused, error, refetch } = useQuery({
    queryKey: ['parent-children', activeSchoolId],
    queryFn: async () => {
      const response = await apiGet<{ items: ChildProfile[] }>(
        '/academics/students',
        { schoolId: activeSchoolId, limit: 50 },
        roleRequest('Parent'),
      )
      return response.items ?? []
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
