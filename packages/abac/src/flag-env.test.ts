import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { tenantHash } from '@edforge/config/tenant-hash'

async function flagOn(): Promise<boolean> {
  vi.resetModules()
  const { renderHook } = await import('@testing-library/react')
  const { createElement } = await import('react')
  const { ABACContext } = await import('./hooks')
  const { useFinanceFlag } = await import('./finance-flag')
  const value = { user: { tenantId: 'someone-else' } } as never
  const wrapper = ({ children }: { children: React.ReactNode }) => createElement(ABACContext.Provider, { value }, children)
  return renderHook(() => useFinanceFlag('finS5Contracts'), { wrapper }).result.current
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('the flag overrides come from the build environment', () => {
  it('turns a finance flag on from VITE_FINANCE_UI_FLAG_OVERRIDES', async () => {
    vi.stubEnv('VITE_FINANCE_UI_FLAG_OVERRIDES', '{"finS5Contracts":"all"}')
    expect(await flagOn()).toBe(true)
  })

  it('keeps the default when no override is set and the tenant is not listed', async () => {
    expect(await flagOn()).toBe(false)
  })

  it('turns a flag on for a tenant whose hash the build lists', async () => {
    vi.stubEnv('PUBLIC_INTERNAL_TENANT_HASHES', tenantHash('someone-else'))
    expect(await flagOn()).toBe(true)
  })

  it('never reads the raw list: a tenant id as written turns nothing on', async () => {
    vi.stubEnv('VITE_INTERNAL_TENANT_IDS', 'someone-else')
    vi.stubEnv('PUBLIC_INTERNAL_TENANT_HASHES', 'someone-else')
    expect(await flagOn()).toBe(false)
  })
})

// Rsbuild's define replaces only a literal `import.meta.env.NAME`. `(import.meta as {...}).env` then `.NAME`
// leaves the whole object unresolved, so every VITE_ flag silently stayed at its default in a built app.
describe('flag files read the environment by literal name', () => {
  for (const file of readdirSync(__dirname).filter((f) => /-flag\.ts$/.test(f))) {
    it(`${file} never reads import.meta.env as an object`, () => {
      const source = readFileSync(join(__dirname, file), 'utf8')
      expect(source).not.toMatch(/import\.meta\s+as\s/)
      expect(source).not.toMatch(/const\s+ENV\s*=/)
      expect(source).toMatch(/import\.meta\.env\.VITE_/)
    })
  }
})
