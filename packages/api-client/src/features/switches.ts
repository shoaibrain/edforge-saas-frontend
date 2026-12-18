/**
 * Which unfinished or backend-gated parts a tenant sees. The server's answer
 * is `featureSwitches` on `GET /tenants/my/settings?include=switches`
 * (#2200 decision 5, PR #2220): one boolean per `acad*` switch, a missing key
 * reads as off. Hiding is only the UI's half: a route answers `*_DISABLED`
 * while its switch is off, and that answer stays the real guard.
 *
 * Dark by default: while the answer loads, when it fails, when the server
 * predates the switches, and for any key it leaves out.
 */
import type { QueryClient } from '@tanstack/react-query'
import { apiGet } from '../index'
import { isFeatureKey, type FeatureKey } from './keys'

export type FeatureSwitches = Partial<Record<FeatureKey, boolean>>

export const featureSwitchesKey = ['tenant', 'my', 'featureSwitches'] as const

const NONE: FeatureSwitches = Object.freeze({})

function readSwitches(raw: unknown): FeatureSwitches {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return NONE
  const out: FeatureSwitches = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isFeatureKey(key) && typeof value === 'boolean') out[key] = value
  }
  return out
}

/**
 * Local and dev builds only: `PUBLIC_FEATURE_SWITCHES=acadLibrary,acadTransport`
 * turns those on without a server. Production builds never read it.
 */
interface BuildEnv {
  DEV?: unknown
  PUBLIC_FEATURE_SWITCHES?: unknown
}

export function buildTimeSwitches(env: BuildEnv = import.meta.env): FeatureSwitches | null {
  if (!env.DEV || typeof env.PUBLIC_FEATURE_SWITCHES !== 'string') return null
  const on: FeatureSwitches = {}
  for (const part of env.PUBLIC_FEATURE_SWITCHES.split(',')) {
    const key = part.trim()
    if (isFeatureKey(key)) on[key] = true
  }
  return on
}

export async function fetchFeatureSwitches(): Promise<FeatureSwitches> {
  const local = buildTimeSwitches()
  if (local) return local
  const settings = await apiGet<{ featureSwitches?: unknown }>(
    '/tenants/my/settings',
    { include: 'switches' },
    { meta: { gracefulDegradation: true } },
  )
  return readSwitches(settings?.featureSwitches)
}

export const featureSwitchesQuery = () => ({
  queryKey: featureSwitchesKey,
  queryFn: fetchFeatureSwitches,
  staleTime: 5 * 60 * 1000,
  retry: false,
  refetchOnWindowFocus: false,
})

export const switchIsOn = (switches: FeatureSwitches | undefined, key: FeatureKey): boolean => switches?.[key] === true

/**
 * For a route's `beforeLoad` and other code outside React: reads the same
 * cached answer, and resolves `false` on any failure.
 *
 *     beforeLoad: async () => { if (!(await isFeatureOn(queryClient, 'acadLibrary'))) throw notFound() }
 */
export async function isFeatureOn(queryClient: QueryClient, key: FeatureKey): Promise<boolean> {
  try {
    return switchIsOn(await queryClient.ensureQueryData(featureSwitchesQuery()), key)
  } catch {
    return false
  }
}

/** Drops the entries whose `feature` is dark, for nav lists and route tables. */
export function withFeatures<T extends { feature?: FeatureKey }>(items: readonly T[], isOn: (key: FeatureKey) => boolean): T[] {
  return items.filter((item) => !item.feature || isOn(item.feature))
}
