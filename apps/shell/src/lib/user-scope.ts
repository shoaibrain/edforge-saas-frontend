import { clearSignalAcks } from '@edforge/ui'
import { purgeUserScopedStorage } from '@edforge/config/user-storage'
import { purgeRuntimeCaches } from '../sw/register'
import { dropPushSubscription } from './push-device'
import { queryClient } from './query-client'
import { useRecentlyVisitedStore } from '../hooks/useRecentlyVisited'

/**
 * Drops everything read or kept for the signed-in person: every cached query
 * (all apps share this client) and the per-person browser state. Run on sign-out
 * and when a different person signs in, so nobody sees the previous person's data.
 * `keepDrafts` keeps the owner-stamped roll-call and mark drafts when a
 * session merely expired. The returned promise settles once the runtime
 * caches are purged (it never rejects).
 */
export function resetUserScopedState(opts: { keepDrafts?: boolean } = {}): Promise<unknown> {
  void queryClient.cancelQueries()
  queryClient.clear()
  useRecentlyVisitedStore.getState().clearPages()
  clearSignalAcks()
  // Drafts, onboarding, the payment callback and the last school (H5, S1-10).
  purgeUserScopedStorage(opts)
  // Alerts for the person leaving must stop reaching this device; a session that merely expired keeps them.
  if (!opts.keepDrafts) void dropPushSubscription()
  // Every cached response but this build's app shell (S1-19). Callers that reload wait for it.
  return purgeRuntimeCaches()
}
