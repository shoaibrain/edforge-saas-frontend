/** The account's schools a student can move to. */
import { useQuery } from '@tanstack/react-query'
import { retryTransient } from '@edforge/api-client/errors'
import { listTenantSchools } from '../services/academics.service'

export function useTenantSchools(enabled = true) {
  return useQuery({
    queryKey: ['schools', 'tenant'],
    queryFn: listTenantSchools,
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: retryTransient(2),
  })
}
