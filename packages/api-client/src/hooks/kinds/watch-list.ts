/**
 * The counselor's watch list (edforge #2499): students a counselor added, and
 * students over a line the school sets. The server answers a counselor, the
 * leaders the school names and the organization admin.
 */
import type { WatchListResponse } from '@aibrains/shared-types'
import { apiGet } from '../../index'
import { asStaff, useKindRead, type Access, type Id } from './read'

/** The server's largest page. */
const PAGE = 200

export function useWatchList(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: ['watch-list', schoolId],
    fetch: () => apiGet<WatchListResponse>('/academics/watch-list', { schoolId, limit: PAGE }, asStaff),
    ready: !!schoolId, canRead, awaitsRelease: true,
  })
}
