import { afterEach, describe, expect, it, vi } from 'vitest'

async function settingsItemIds(): Promise<string[]> {
  vi.resetModules()
  const { SIDEBAR_MODULES } = await import('../sidebar-modules')
  return SIDEBAR_MODULES.settings.groups.flatMap((group) => group.items.map((item) => item.id))
}

describe('Auth Debug sidebar entry', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('is not in the Settings nav of a production build', async () => {
    vi.stubEnv('DEV', false)
    expect(await settingsItemIds()).not.toContain('auth-debug')
  })

  it('is in the Settings nav of a development build', async () => {
    vi.stubEnv('DEV', true)
    expect(await settingsItemIds()).toContain('auth-debug')
  })
})
