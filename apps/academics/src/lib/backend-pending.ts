import { toast } from 'sonner'

/**
 * Endpoints the UI epic needs that the backend has not built yet (Platform
 * Core epic, edforge#1164 / #1180). A page calls `backendPending` once per
 * feature: every endpoint is logged, and the first call per feature on a page
 * load shows one toast, so testers see what is still missing. Grep
 * `backendPending(` to find every place to wire once the backend lands.
 */
export type PendingEndpoint =
  | 'POST /academics/courses/validate'
  | 'GET /academics/courses/code-availability'
  | 'GET /academics/courses/:id/impact'

const announced = new Set<string>()

export function backendPending(feature: string, endpoints: PendingEndpoint[]): void {
  for (const endpoint of endpoints) console.info(`[backend-pending] ${feature}: ${endpoint}`)
  if (announced.has(feature)) return
  announced.add(feature)
  toast.info(`${feature}: waiting on the backend`, {
    id: `backend-pending:${feature}`,
    description: endpoints.join(' · '),
  })
}

export function resetBackendPendingForTest(): void {
  announced.clear()
}
