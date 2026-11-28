import { toast } from 'sonner'

/**
 * A control whose endpoint the backend has not built yet. Each app makes its
 * own instance over its own union of pending endpoints, so `grep backendPending(`
 * in an app finds every place to wire once the backend lands.
 *
 * Every call logs each endpoint; the first call per feature on a page load
 * shows one toast. A button that does nothing yet passes `{ everyClick: true }`
 * so each click answers, not only the first.
 */
export interface BackendPendingOptions {
  everyClick?: boolean
  /**
   * The translated toast, e.g. "Rebuild results: waiting on the backend" in
   * the user's language. When given, endpoints go to the console only, so
   * route names and ask ids never reach schools.
   */
  description?: { title: string; body?: string }
}

export interface BackendPending<E extends string> {
  backendPending: (feature: string, endpoints: E[], opts?: BackendPendingOptions) => void
  resetBackendPendingForTest: () => void
}

export function createBackendPending<E extends string>(): BackendPending<E> {
  const announced = new Set<string>()
  const lastClick = new Map<string, string | number>()

  function backendPending(feature: string, endpoints: E[], opts: BackendPendingOptions = {}): void {
    for (const endpoint of endpoints) console.info(`[backend-pending] ${feature}: ${endpoint}`)
    const title = opts.description?.title ?? `${feature}: waiting on the backend`
    const description = opts.description ? opts.description.body : endpoints.join(' · ')
    if (opts.everyClick) {
      // A fresh toast per click: reusing an id updates the toast in place
      // without restarting its timer, so a click near its end showed nothing.
      const previous = lastClick.get(feature)
      if (previous !== undefined) toast.dismiss(previous)
      lastClick.set(feature, toast.info(title, { description }))
      return
    }
    if (announced.has(feature)) return
    announced.add(feature)
    toast.info(title, { id: `backend-pending:${feature}`, description })
  }

  function resetBackendPendingForTest(): void {
    announced.clear()
    lastClick.clear()
  }

  return { backendPending, resetBackendPendingForTest }
}
