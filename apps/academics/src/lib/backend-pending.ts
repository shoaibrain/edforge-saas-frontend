import { useCallback } from 'react'
import { createBackendPending } from '@edforge/ui'
import { useAcademicsI18n } from './i18n'

/**
 * Endpoints the UI epic needs that the backend has not built yet (Platform
 * Core epic: classrooms proposed 2026-11-17; school-wide classroom pages
 * edforge#1247–#1251).
 * A page calls `backendPending` once per feature: every endpoint is logged,
 * and the first call per feature on a page load shows one toast, so testers
 * see what is still missing. A button that does nothing yet passes
 * `{ everyClick: true }`, so each click answers instead of only the first.
 * Grep `backendPending(` to find every place to wire once the backend lands.
 */
export type PendingEndpoint =
  | 'POST /messages · classroom teachers, guardians of absent students'
  | 'Guardian roles · name another emergency contact (edforge#1261)'
  // Wave 4 exams (docs/design/wave-4/specs/academics-exams-implementation-plan.md §8)
  | 'POST /academics/exams/:id/results/regenerate (B4)'
  | 'POST /academics/exams/:id/result-cards/publish · publish a Final with its cards at once (B3)'
  | 'GET /academics/exams/:id/summary · cursor + sort on result cards (B17)'
  | 'PATCH /academics/exams/:id/scores/:scoreId · componentScores (B10)'
  | 'DELETE /academics/exams/:id/scores/:scoreId (B10)'

export const { backendPending, resetBackendPendingForTest } = createBackendPending<PendingEndpoint>()

/**
 * `backendPending` with the feature named in the user's language: the toast
 * reads "{feature}: waiting on EdForge"; endpoints and ask ids stay in the
 * console. `featureKey` is an i18n key under `examModule.pending.features`.
 */
export function useBackendPending() {
  const { t } = useAcademicsI18n()
  return useCallback(
    (featureKey: string, endpoints: PendingEndpoint[], opts: { everyClick?: boolean } = {}) => {
      const feature = t(`examModule.pending.features.${featureKey}`)
      backendPending(featureKey, endpoints, { ...opts, description: { title: t('examModule.pending.title', { feature }), body: t('examModule.pending.body') } })
    },
    [t],
  )
}
