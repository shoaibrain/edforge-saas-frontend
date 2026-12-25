// @vitest-environment node
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { sha256Hex, tenantHash } from '@edforge/config/tenant-hash'
import { internalTenantDefines } from '../internal-tenants'

const vars = (raw?: string) => ({
  'import.meta.env.VITE_API_URL': '"http://api.test"',
  ...(raw === undefined ? {} : { 'import.meta.env.VITE_INTERNAL_TENANT_IDS': JSON.stringify(raw), 'process.env.VITE_INTERNAL_TENANT_IDS': JSON.stringify(raw) }),
})

describe('the build defines only hashes of the internal tenant list', () => {
  it('the app hash matches node SHA-256 across block edges and non-ASCII text', () => {
    for (const s of ['a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'a'.repeat(119), 'a'.repeat(1000), 'tenant-é-✓', '00000000-0000-4000-8000-000000000001'])
      expect(sha256Hex(s), s.slice(0, 10)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'))
  })

  it('takes the raw list out of the defines and puts its hashes in', () => {
    const out = internalTenantDefines(vars('t-1, t-2'), {})
    expect(Object.keys(out).filter((k) => k.includes('INTERNAL_TENANT_IDS'))).toEqual([])
    expect(JSON.stringify(out)).not.toMatch(/t-1|t-2/)
    expect(JSON.parse(out['import.meta.env.PUBLIC_INTERNAL_TENANT_HASHES'])).toBe(`${tenantHash('t-1')},${tenantHash('t-2')}`)
    expect(out['import.meta.env.VITE_API_URL']).toBe('"http://api.test"')
  })

  it('reads the list from the environment first, as Vercel sets it', () => {
    const out = internalTenantDefines(vars(), { VITE_INTERNAL_TENANT_IDS: 't-9' })
    expect(JSON.parse(out['import.meta.env.PUBLIC_INTERNAL_TENANT_HASHES'])).toBe(tenantHash('t-9'))
  })

  it('defines an empty list when none is set', () => {
    expect(JSON.parse(internalTenantDefines(vars(), {})['import.meta.env.PUBLIC_INTERNAL_TENANT_HASHES'])).toBe('')
  })
})
