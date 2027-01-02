/**
 * What the School papers page reads: the school's own papers; for the leaders
 * also the dated papers about to run out, the teachers' licences, the staff
 * they belong to and who drives which bus.
 */
import { useQuery } from '@tanstack/react-query'
import type { CredentialResponseDto, DocumentActorRole } from '@aibrains/shared-types'
import { apiGet } from '@edforge/api-client'
import { useBuses, useExpiringDocuments, useRoutes, useSchoolDocuments } from '@edforge/api-client/hooks'
import { useAllStaff } from './useAllStaff'
import { isLeft } from '../lib/people/staff-profile'

/** As far ahead as the server looks (the runway shows 60 days of it; the rest names what is next). */
const AHEAD = 120

const LEADERS: readonly DocumentActorRole[] = ['TenantAdmin', 'Principal', 'VicePrincipal']

export function useSchoolPapers(schoolId: string, roles: readonly DocumentActorRole[]) {
  const leads = roles.some((role) => LEADERS.includes(role))
  const own = useSchoolDocuments(schoolId)
  const ready = own.state === 'ready'
  const expiring = useExpiringDocuments(schoolId, AHEAD, { canRead: leads && ready })
  const credentials = useQuery({
    queryKey: ['credentials', 'expiring', schoolId, AHEAD],
    queryFn: () => apiGet<CredentialResponseDto[]>('/credentials/expiring', { days: AHEAD }),
    enabled: leads && ready,
    staleTime: 60_000,
    retry: false,
  })
  const staff = useAllStaff(schoolId, { canRead: leads && ready })
  const buses = useBuses(schoolId, { canRead: leads && ready })
  const routes = useRoutes(schoolId, { canRead: leads && ready })

  const here = staff.rows.filter((person) => !isLeft({ status: 'active', employmentStatus: person.employmentStatus }))
  /** "Bus 2" for its driver. A school without buses answers none. */
  const busOf = (staffId: string) => {
    const route = routes.data?.items.find((r) => r.driverStaffId === staffId && r.isActive !== false)
    return route && (buses.data?.items.find((v) => v.vehicleId === route.vehicleId)?.label ?? route.name)
  }

  return {
    own,
    leads,
    staff: new Map(here.map((person) => [person.staffId, person])),
    busOf,
    expiring: expiring.data?.items ?? [],
    credentials: credentials.data ?? [],
    /** The dated papers are still on their way. */
    waiting: leads && ready && (expiring.state === 'loading' || credentials.isLoading || staff.state === 'loading'),
    /** Which papers run out is not known: the runway would be wrong without them. */
    expiringFailed: leads && expiring.state !== 'ready' && expiring.state !== 'loading' && expiring.state !== 'off',
    licensesFailed: leads && (credentials.isError || staff.state === 'failed'),
    retry: () => {
      expiring.refetch()
      void credentials.refetch()
      staff.refetch()
    },
  }
}
