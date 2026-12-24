import { describe, expect, it } from 'vitest'
import { isInternalTenant, sha256Hex, tenantHash } from '../tenant-hash'

// Known SHA-256 values (FIPS 180-2 examples and the empty string).
const KNOWN: Record<string, string> = {
  '': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  abc: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq: '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
}

describe('the internal tenant list ships as hashes', () => {
  it('sha256Hex is SHA-256', () => {
    for (const [text, hex] of Object.entries(KNOWN)) expect(sha256Hex(text)).toBe(hex)
  })

  it('a tenant is internal only when its hash is listed, never by its id', () => {
    expect(tenantHash('t-1')).toBe(sha256Hex('edforge-internal-tenant:t-1'))
    expect(isInternalTenant('t-1', [tenantHash('t-1')])).toBe(true)
    expect(isInternalTenant('t-1', ['t-1'])).toBe(false)
    expect(isInternalTenant('t-2', [tenantHash('t-1')])).toBe(false)
    expect(isInternalTenant(undefined, [tenantHash('t-1')])).toBe(false)
    expect(isInternalTenant('t-1', [])).toBe(false)
  })
})
