import { clearSignalAcks } from '@edforge/ui'
import { queryClient } from './query-client'
import { useRecentlyVisitedStore } from '../hooks/useRecentlyVisited'

/**
 * Drops everything read or kept for the signed-in person: every cached query
 * (all apps share this client) and the per-person browser state. Run on sign-out
 * and when a different person signs in, so nobody sees the previous person's data.
 */
export function resetUserScopedState(): void {
  void queryClient.cancelQueries()
  queryClient.clear()
  useRecentlyVisitedStore.getState().clearPages()
  clearSignalAcks()
}
