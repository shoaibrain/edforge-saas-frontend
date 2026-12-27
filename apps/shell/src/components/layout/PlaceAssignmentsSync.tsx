/**
 * Reads what the signed-in person is assigned to at the school and tells the
 * frame. A school with the module off is never asked, and an answer that
 * refuses them means they hold nothing there.
 */
import { useContext, useEffect, useMemo } from 'react'
import { QueryClientContext } from '@tanstack/react-query'
import { useMyTrips, useOwnAccount, useResidences } from '@edforge/api-client/hooks'
import { setAssigned, type PlaceAssignment } from '../../config/place-assignments'
import { isPortalRole, rolesAt } from '../../lib/shell-people'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'

export function PlaceAssignmentsSync() {
  // A frame drawn with no data layer (a fixture, a test) has nothing to ask.
  return useContext(QueryClientContext) ? <Reads /> : null
}

function Reads() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  // The organization admin already has every place; a family has no staff assignment.
  const staff = !!user && !!schoolId && user.globalRole !== 'TenantAdmin' && rolesAt(user, schoolId).some((role) => !isPortalRole(role))
  const residences = useResidences(schoolId, { canRead: staff })
  const trips = useMyTrips(schoolId, { canRead: staff })
  const account = useOwnAccount(user?.id, { canRead: staff && Array.isArray(residences.data) && residences.data.length > 0 })
  const staffId = account.data?.staffId

  const held = useMemo(() => {
    const out: PlaceAssignment[] = []
    if (!staff) return out
    // These only decide what the frame draws: an answer of another shape means no assignment, never a broken page.
    const homes = Array.isArray(residences.data) ? residences.data : []
    const crew = Array.isArray(trips.data?.items) ? trips.data.items : []
    if (staffId && homes.some((r) => r.isActive && r.wardenStaffIds?.includes(staffId))) out.push('warden')
    if (crew.some((t) => t.crewRole === 'driver')) out.push('driver')
    if (crew.some((t) => t.crewRole === 'aide')) out.push('helper')
    return out
  }, [staff, staffId, residences.data, trips.data])

  useEffect(() => setAssigned(schoolId, held), [schoolId, held])
  return null
}
