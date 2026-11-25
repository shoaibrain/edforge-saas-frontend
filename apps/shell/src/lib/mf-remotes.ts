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

export function preloadAppRemotes(): void {
  registerAppRemotes()
  void preloadRemote(REMOTES.map((r) => ({ nameOrAlias: r.name }))).catch((error: unknown) => {
    console.warn('[MFE] Remote preload failed', error)
  })
}
