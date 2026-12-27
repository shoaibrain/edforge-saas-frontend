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
import { storageOwner, type StorageOwner } from '@edforge/config/user-storage'
import { apiGet } from '../index'
import { LOCAL_DEFAULT_ON, isFeatureKey, type FeatureKey } from './keys'

export type FeatureSwitches = Partial<Record<FeatureKey, boolean>>

/** One answer per tenant and person, so a sign-in as someone else on this device never reads the last one's. */
export const featureSwitchesKey = (who: StorageOwner | null = storageOwner()) =>
  ['tenant', who?.tenantId ?? null, who?.userId ?? null, 'featureSwitches'] as const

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
 * turns those on without a server, and `-v2Frame` turns a default-on key off.
 * Production builds never read it.
 */
interface BuildEnv {
  DEV?: unknown
  PUBLIC_FEATURE_SWITCHES?: unknown
}

// Rsbuild replaces only a literal `import.meta.env.NAME` at build time, so each is read by name here.
const BUILD_ENV = (): BuildEnv => ({
  DEV: import.meta.env.DEV,
  PUBLIC_FEATURE_SWITCHES: import.meta.env.DEV ? import.meta.env.PUBLIC_FEATURE_SWITCHES : undefined,
})

export function buildTimeSwitches(env: BuildEnv = BUILD_ENV()): FeatureSwitches | null {
  if (!env.DEV || typeof env.PUBLIC_FEATURE_SWITCHES !== 'string') return null
  const parts = env.PUBLIC_FEATURE_SWITCHES.split(',').map((part) => part.trim()).filter(Boolean)
  // Only default-on keys turned off (`-v2Frame`): the school's own switches still come from the server.
  if (parts.length > 0 && parts.every((part) => part.startsWith('-'))) return null
  const on: FeatureSwitches = {}
  for (const key of parts) if (isFeatureKey(key)) on[key] = true
  return on
}

/** The default-on keys a local build turns off (`-v2Frame`). */
export function localOffKeys(env: BuildEnv = BUILD_ENV()): ReadonlySet<FeatureKey> {
  if (!env.DEV || typeof env.PUBLIC_FEATURE_SWITCHES !== 'string') return new Set()
  const off = new Set<FeatureKey>()
  for (const part of env.PUBLIC_FEATURE_SWITCHES.split(',')) {
    const key = part.trim().replace(/^-/, '')
    if (part.trim().startsWith('-') && isFeatureKey(key) && LOCAL_DEFAULT_ON.has(key)) off.add(key)
  }
  return off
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

/**
 * The server asks academics for its switches and leaves them all out when that read
 * fails, so an answer naming none of these says nothing about them: not "off". An answer
 * with no switches at all is a server that has none: everything off.
 */
const ACADEMICS_ALWAYS_NAMES: readonly FeatureKey[] = ['acadConversations', 'acadSystemMessages', 'acadLibrary']

export const switchUnread = (switches: FeatureSwitches | undefined, key: FeatureKey): boolean =>
  !LOCAL_DEFAULT_ON.has(key) && !!switches && Object.keys(switches).length > 0 && switches[key] === undefined && ACADEMICS_ALWAYS_NAMES.every((k) => switches[k] === undefined)

const FRESH_SWITCHES_MS = 5 * 60 * 1000
const PART_ANSWER_MS = 15 * 1000

export const featureSwitchesQuery = (who: StorageOwner | null = storageOwner()) => ({
  queryKey: featureSwitchesKey(who),
  queryFn: fetchFeatureSwitches,
  // A part answer is soon asked for again.
  staleTime: (query: { state: { data?: FeatureSwitches } }) => (switchUnread(query.state.data, 'acadConversations') ? PART_ANSWER_MS : FRESH_SWITCHES_MS),
  retry: false,
  refetchOnWindowFocus: false,
})

export const switchIsOn = (switches: FeatureSwitches | undefined, key: FeatureKey): boolean =>
  LOCAL_DEFAULT_ON.has(key) ? !localOffKeys().has(key) : switches?.[key] === true

/**
 * For a route's `beforeLoad` and other code outside React: reads the same
 * cached answer, and resolves `false` on any failure.
 *
 *     beforeLoad: async () => { if (!(await isFeatureOn(queryClient, 'acadLibrary'))) throw notFound() }
 */
export async function isFeatureOn(queryClient: QueryClient, key: FeatureKey): Promise<boolean> {
  if (LOCAL_DEFAULT_ON.has(key)) return switchIsOn(undefined, key)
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
