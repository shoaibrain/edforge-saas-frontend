import { describe, expect, it } from 'vitest'
import { getMFSharedConfig } from './mf-shared'

describe('mf-shared — governance-body archetype registry singleton', () => {
  it('registers @edforge/archetype as a shared singleton (host + remote)', () => {
    for (const role of ['host', 'remote'] as const) {
      const cfg = getMFSharedConfig(role)
      const entry = cfg['@edforge/archetype']
      expect(entry, '@edforge/archetype missing from MF shared config').toBeDefined()
      expect(entry.singleton, '@edforge/archetype must be a singleton').toBe(true)
      expect(entry.eager, '@edforge/archetype must not be eager').toBe(false)
      expect(entry.requiredVersion, '@edforge/archetype requiredVersion drifted').toBe('0.0.1')
    }
  })

  it('keeps @edforge/forms a singleton (regression fence)', () => {
    const cfg = getMFSharedConfig('host')
    expect(cfg['@edforge/forms'].singleton).toBe(true)
  })

  // @edforge/config has NO "." export — only subpaths
  // (./school-context-channel, ./resolved-settings, …), and all consumers
  // import by subpath. A bare '@edforge/config' share key matches only the
  // exact request string, so it NEVER engages: each container silently
  // bundles its own copy of the school-context-channel and its module-scope
  // _lastPayload, breaking the cross-MFE synchronous settings read (the
  // 2026-07-09 finance USD-flash bug). Only the trailing-slash PREFIX key
  // matches subpath requests.
  it('shares @edforge/config via the trailing-slash prefix key, never the bare key', () => {
    for (const role of ['host', 'remote'] as const) {
      const cfg = getMFSharedConfig(role)
      const prefix = cfg['@edforge/config/']
      expect(prefix, "'@edforge/config/' prefix share missing").toBeDefined()
      expect(prefix.singleton, 'school-context-channel must be a cross-container singleton').toBe(true)
      expect(prefix.eager).toBe(false)
      expect(cfg['@edforge/config'], 'bare @edforge/config key is a no-op (no "." export) — remove it').toBeUndefined()
    }
  })

  // An eager share is inlined into the shell entry and every remoteEntry.js,
  // which put the whole app on the sign-in page's critical path.
  it('shares nothing eagerly', () => {
    for (const role of ['host', 'remote'] as const) {
      const eager = Object.entries(getMFSharedConfig(role)).filter(([, v]) => v.eager).map(([k]) => k)
      expect(eager).toEqual([])
    }
  })

  it('shares zod within the ~3.24.4 bug fence the package pins use', () => {
    for (const role of ['host', 'remote'] as const) {
      expect(getMFSharedConfig(role).zod.requiredVersion).toBe('~3.24.4')
    }
  })
})
