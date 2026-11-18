import { toast } from 'sonner'

/**
 * Endpoints the UI epic needs that the backend has not built yet (Platform
 * Core epic: courses edforge#1164 / #1180; classrooms proposed 2026-11-17).
 * A page calls `backendPending` once per feature: every endpoint is logged,
 * and the first call per feature on a page load shows one toast, so testers
 * see what is still missing. A button that does nothing yet passes
 * `{ everyClick: true }`, so each click answers instead of only the first.
 * Grep `backendPending(` to find every place to wire once the backend lands.
 */
export type PendingEndpoint =
  | 'POST /academics/courses/validate'
  | 'GET /academics/courses/code-availability'
  | 'GET /academics/courses/:id/impact'
  | 'POST /academics/sections/check'
  | 'GET /academics/sections/identifier-availability'
  | 'GET /academics/sections/availability'
  | 'GET /academics/sections/:id/impact'
  | 'POST /academics/sections/:id/close'
  | 'GET /academics/sections/:id/roster.pdf'
  | 'POST /academics/sections/:id/students/:studentId/move'
  | 'POST|PATCH /academics/sections · meetings[]'
  | 'POST|PATCH /academics/sections · staff[] with positions'
  | 'POST|PATCH /academics/sections · educationalEnvironment, instructionLanguage'
  | 'PATCH /academics/sections/:id · effectiveDate'

const announced = new Set<string>()

export function backendPending(feature: string, endpoints: PendingEndpoint[], opts: { everyClick?: boolean } = {}): void {
  for (const endpoint of endpoints) console.info(`[backend-pending] ${feature}: ${endpoint}`)
  if (!opts.everyClick && announced.has(feature)) return
  announced.add(feature)
  toast.info(`${feature}: waiting on the backend`, {
    id: `backend-pending:${feature}`,
    description: endpoints.join(' · '),
  })
}

export function resetBackendPendingForTest(): void {
  announced.clear()
}
