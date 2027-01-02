/**
 * Shared QueryClient instance.
 *
 * Extracted from bootstrap.tsx so it can be imported by non-React code
 * (e.g. Zustand store actions) while remaining the single instance
 * used by <QueryClientProvider> in the app root.
 *
 * All MFE modules share this same instance because @tanstack/react-query
 * is configured as singleton: true in the Module Federation shared config.
 */

import { QueryClient, QueryCache, MutationCache, onlineManager } from '@tanstack/react-query'
import { toast } from 'sonner'
import { i18n } from '@edforge/i18n'
import { isUnansweredWrite, retryTransient, setNoAnswerWords } from '@edforge/api-client/errors'
import { queryMatchesSchool } from './school-queries'

// Errors surface as a toast only when they belong to the school the user
// just switched to. The latch is independent of the live transition flag:
// queries retry with backoff and can fail well after the overlay's hard
// cap has cleared the flag, and the failure still deserves surfacing.
const TRANSITION_ERROR_WINDOW_MS = 30_000

let transitionErrorToast: { schoolId: string; startedAt: number; fired: boolean; onFail?: () => void } | null = null

export function armSchoolTransitionErrorToast(schoolId: string, onFail?: () => void): void {
  transitionErrorToast = { schoolId, startedAt: Date.now(), fired: false, onFail }
}

function maybeToastTransitionError(error: unknown, query: { queryKey: readonly unknown[] }): void {
  const latch = transitionErrorToast
  if (!latch || latch.fired) return
  if (Date.now() - latch.startedAt > TRANSITION_ERROR_WINDOW_MS) return
  // 404s are expected for schools without the resource yet (e.g. a `setup`
  // school has no configuration) — not a switch failure.
  const status = (error as { response?: { status?: number } })?.response?.status
  // 403 is a read this person's role doesn't have; the page that asked says so itself.
  if (status === 404 || status === 403) return
  if (!queryMatchesSchool(latch.schoolId)(query)) return
  latch.fired = true
  latch.onFail?.()
  toast.error('Some data failed to load after switching schools', {
    description: 'Refresh the page or switch schools again to retry.',
  })
}

/**
 * With no connection, a read that has nothing to show fails: left waiting it is
 * neither loading nor failed, and a list draws that as empty. A read that has
 * data waits instead, so what is on screen stays and no page turns into an error.
 */
type Defaulted = { queryHash: string; networkMode?: 'online' | 'always' }
const defaultQueryOptions = QueryClient.prototype.defaultQueryOptions as unknown as (this: QueryClient, options: unknown) => Defaulted

class AppQueryClient extends QueryClient {
  override defaultQueryOptions = ((options: unknown) => {
    const defaulted = defaultQueryOptions.call(this, options)
    const hasData = this.getQueryCache().get(defaulted.queryHash)?.state.data !== undefined
    defaulted.networkMode = hasData ? 'online' : 'always'
    return defaulted
  }) as unknown as QueryClient['defaultQueryOptions']
}

// The library takes a page to start online. A page opened offline would then never see the connection
// come back, and its failed reads would stay until something asked for them again.
if (!navigator.onLine) onlineManager.setOnline(false)

setNoAnswerWords((kind) =>
  String(i18n.t(kind === 'offline' ? 'common:needsConnection' : kind === 'write' ? 'common:unanswered' : 'common:unreachable')),
)

export const queryClient = new AppQueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      console.error('[React Query] Query error', {
        queryKey: query.queryKey,
        message: error.message,
        status: (error as any)?.response?.status,
      })
      maybeToastTransitionError(error, query)
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      console.error('[React Query] Mutation error', {
        mutationKey: mutation.options.mutationKey,
        message: error.message,
        status: (error as any)?.response?.status,
      })
      if (!navigator.onLine) toast.error(String(i18n.t('common:needsConnection')), { id: 'needs-connection' })
      // The server may hold the write: read it again, so "check before trying again" shows what it has.
      if (isUnansweredWrite(error)) void queryClient.invalidateQueries()
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      retry: retryTransient(1),
      refetchOnReconnect: true,
    },
    // TanStack's default holds a save pressed offline and sends it by itself later. A save goes
    // out when pressed, or fails then. Screens that keep work offline have their own queue.
    mutations: {
      networkMode: 'always',
    },
  },
})
