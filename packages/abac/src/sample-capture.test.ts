import { tenantHash } from '@edforge/config/tenant-hash'
import { afterEach, describe, expect, it, vi } from 'vitest'

async function load() {
  vi.resetModules()
  return (await import('./sample-capture')).isSampleCapture
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('isSampleCapture: the mocked capture build, signed in to its sample school', () => {
  it('a real build never is, not even for a school on the internal list, and never reads who is signed in', async () => {
    vi.stubEnv('PUBLIC_INTERNAL_TENANT_HASHES', tenantHash('sample-school'))
    const isSampleCapture = await load()
    const signedInTo = vi.fn(() => 'sample-school')
    expect(isSampleCapture(signedInTo)).toBe(false)
    expect(signedInTo).not.toHaveBeenCalled()
  })

  it('the capture build is for its sample school only', async () => {
    vi.stubEnv('PUBLIC_SAMPLE_PARTS', 'edforge-sample-parts')
    vi.stubEnv('PUBLIC_INTERNAL_TENANT_HASHES', tenantHash('sample-school'))
    const isSampleCapture = await load()
    expect(isSampleCapture(() => 'sample-school')).toBe(true)
    expect(isSampleCapture(() => 'another-school')).toBe(false)
    expect(isSampleCapture(() => undefined)).toBe(false)
  })
})
