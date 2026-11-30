import { preloadRemote, registerRemotes } from '@module-federation/enhanced/runtime'

// Registered at runtime, not in rsbuild.config.ts: a statically declared remote
// makes the MF runtime fetch its remoteEntry.js on every page, including /login.
const REMOTES = [
  { name: 'academics', devPort: 3002 },
  { name: 'people', devPort: 3006 },
  { name: 'finance', devPort: 3003 },
  // analytics: PARKED — the adoption dashboard fails with a backend 403.
  // Re-register when fixed. See docs/deferred/parked-mfes.md.
] as const

let registered = false

function entryUrl(name: string, devPort: number): string {
  return import.meta.env.PROD
    ? `/remotes/${name}/remoteEntry.js?t=${__MF_REMOTE_VERSION__}`
    : `http://localhost:${devPort}/remoteEntry.js`
}

export function registerAppRemotes(): void {
  if (registered) return
  registerRemotes(REMOTES.map((r) => ({ name: r.name, entry: entryUrl(r.name, r.devPort) })))
  registered = true
}

export type AppRemote = (typeof REMOTES)[number]['name']

function preload(names: readonly AppRemote[]): void {
  registerAppRemotes()
  void preloadRemote(names.map((nameOrAlias) => ({ nameOrAlias }))).catch((error: unknown) => {
    console.warn('[MFE] Remote preload failed', error)
  })
}

export function preloadAppRemotes(): void {
  preload(REMOTES.map((r) => r.name))
}

const preloaded = new Set<AppRemote>()

/** One module's remote, fetched when its tab is pressed (once per session). */
export function preloadAppRemote(name: AppRemote): void {
  if (preloaded.has(name)) return
  preloaded.add(name)
  preload([name])
}

interface NetworkInformationLike {
  saveData?: boolean
  effectiveType?: string
}

/**
 * Idle-preloading every remote costs a phone on a slow link bandwidth it may
 * never use (#711 §9). Skip it on phones, with Data Saver on, or on 3G and
 * slower; those users fetch a remote when they press its tab instead.
 */
export function shouldPreloadOnIdle(isPhone: boolean, connection?: NetworkInformationLike): boolean {
  if (isPhone) return false
  if (connection?.saveData) return false
  return !['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '')
}
