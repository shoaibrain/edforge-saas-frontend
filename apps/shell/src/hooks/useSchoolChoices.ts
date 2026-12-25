import { useQuery } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import type { School as SchoolType } from '@edforge/types'
import { useAppStore } from '../stores/app.store'
import { useAuthStore } from '../stores/auth.store'
import { tenantService } from '../services/tenant.service'
import { useShell } from '../lib/shell-context'
import { isPortalRole, rolesAt, workSchoolIds } from '../lib/shell-people'

/** The schools this person can switch between, and how to switch. */
export function useSchoolChoices() {
  const { t: tSettings } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const isTransitioning = useAppStore((s) => s.isSchoolTransitioning)
  const { setActiveSchool } = useShell()

  const { data: allSchools = [], isLoading, isError, fetchStatus, data: answered, refetch } = useQuery({
    queryKey: ['schools', user?.tenantId],
    queryFn: () => tenantService.getSchools(user?.tenantId || ''),
    enabled: !!user?.tenantId,
    staleTime: 5 * 60 * 1000,
  })

  const schoolsArray: SchoolType[] = Array.isArray(allSchools) ? allSchools : []
  const isTenantAdmin = user?.globalRole === 'TenantAdmin'
  const workIds = user ? workSchoolIds(user) : []
  const isStudentOrParent = !!user && !isTenantAdmin && workIds.length === 0 && Object.keys(user.assignments ?? {}).length > 0
  const schools = isTenantAdmin ? schoolsArray : schoolsArray.filter((s) => workIds.includes(s.id) || s.id === activeSchoolId)
  const activeSchool = schoolsArray.find((s) => s.id === activeSchoolId)

  // The work roles there; a family's role only where they hold no other.
  const roleLabel = (schoolId: string): string | undefined => {
    if (!user) return undefined
    const all = rolesAt(user, schoolId)
    const work = all.filter((role) => !isPortalRole(role))
    const roles = work.length > 0 ? work : all
    return roles.length > 0 ? roles.map((role) => tSettings(`usersAccess.schoolRole.${role}`)).join(', ') : undefined
  }

  return {
    user,
    schools,
    hasAnySchool: schoolsArray.length > 0,
    activeSchool,
    activeSchoolId,
    isTenantAdmin,
    isStudentOrParent,
    isLoading,
    /** No answer from GET /schools: an empty list then means "unknown", not "none". */
    loadFailed: !answered && (isError || fetchStatus === 'paused'),
    retry: () => void refetch(),
    isTransitioning,
    roleLabel,
    choose: setActiveSchool,
  }
}
