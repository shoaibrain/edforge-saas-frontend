import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { Script } from 'node:vm'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import * as lib from './lib.mjs'

const SEED = lib.b64urlEncode(new Uint8Array(32).fill(7))
const BUNDLE = lib.formatBundle({ region: 'ap-south-1', clientId: 'abc123client', seed: SEED, totpSecret: '' })

function jwt(claims: Record<string, unknown>): string {
  const part = (o: unknown) => lib.b64urlEncode(new TextEncoder().encode(JSON.stringify(o)))
  return `${part({ alg: 'none' })}.${part(claims)}.sig`
}

const testClaims = (email: string) => ({
  email,
  'custom:tenantName': 'dev-pabson-primary',
  'custom:tenantId': 't-1',
  exp: Math.floor(Date.now() / 1000) + 3600,
  username: 'user-1',
})

describe('persona bundle', () => {
  it('round-trips and rejects malformed values', () => {
    expect(lib.parseBundle(BUNDLE)).toEqual({ generation: '', region: 'ap-south-1', clientId: 'abc123client', seed: SEED, totpSecret: '' })
    expect(() => lib.parseBundle(undefined)).toThrow(/missing or malformed/)
    expect(() => lib.parseBundle('edfp1.ap-south-1.abc.c2hvcnQ.')).toThrow(/shorter than 32 bytes/)
    expect(() => lib.parseBundle(BUNDLE.replace('ap-south-1', 'nowhere'))).toThrow(/region/)
  })

  it('derives a stable, policy-compliant password per persona and purpose', async () => {
    const a = await lib.derivePassword(SEED, 'teacher')
    expect(await lib.derivePassword(SEED, 'teacher')).toBe(a)
    expect(await lib.derivePassword(SEED, 'principal')).not.toBe(a)
    expect(await lib.derivePassword(SEED, 'teacher', 'temporary')).not.toBe(a)
    expect(a).toMatch(/[a-z]/)
    expect(a).toMatch(/[A-Z]/)
    expect(a).toMatch(/\d/)
    expect(a).toMatch(/[^A-Za-z0-9]/)
    expect(a.length).toBeGreaterThanOrEqual(36)
    await expect(lib.derivePassword(SEED, 'janitor')).rejects.toThrow(/Unknown persona/)
  })
})

describe('totp', () => {
  // RFC 6238 appendix B (SHA-1), last six digits.
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
  it.each([
    [59_000, '287082'],
    [1_111_111_109_000, '081804'],
    [2_000_000_000_000, '279037'],
  ])('at %i ms gives %s', async (t, code) => {
    expect(await lib.totp(secret, t)).toBe(code)
  })
})

describe('tenant guard', () => {
  const allow = async () => ({ allowedHashes: [await lib.tenantIdHash('t-1')] })

  it('pins the real test tenant by hash, never by a raw id', () => {
    expect(lib.TEST_TENANT_ID_SHA256).toHaveLength(1)
    expect(lib.TEST_TENANT_ID_SHA256[0]).toMatch(/^[0-9a-f]{64}$/)
  })
  it('accepts an agent persona on an allowed tenant, with or without a tenant name claim', async () => {
    const claims = testClaims(lib.personaEmail('teacher'))
    await expect(lib.assertTestTenant(jwt(claims), await allow())).resolves.toMatchObject({ 'custom:tenantId': 't-1' })
    const { 'custom:tenantName': _n, ...noName } = claims
    await expect(lib.assertTestTenant(jwt(noName), await allow())).resolves.toBeTruthy()
  })
  it('refuses any other tenant without echoing the token', async () => {
    const token = jwt({ ...testClaims(lib.personaEmail('teacher')), 'custom:tenantId': 't-2' })
    const err = await lib.assertTestTenant(token, await allow()).catch((e: Error) => e)
    expect(err.message).toMatch(/Refused/)
    expect(err.message).not.toContain(token)
    expect(err.message).not.toContain('t-2')
    await expect(lib.assertTestTenant(jwt(testClaims(lib.personaEmail('teacher'))))).rejects.toThrow(/Refused/)
  })
  it('refuses a mismatched tenant name and a non-agent account', async () => {
    const renamed = jwt({ ...testClaims(lib.personaEmail('teacher')), 'custom:tenantName': 'pilot-school' })
    await expect(lib.assertTestTenant(renamed, await allow())).rejects.toThrow(/pilot-school/)
    const person = jwt(testClaims('someone@example.com'))
    await expect(lib.assertTestTenant(person, await allow())).rejects.toThrow(/not an agent persona/)
    await expect(lib.assertTestTenant(person, { ...(await allow()), requireAgentEmail: false })).resolves.toBeTruthy()
  })
})

describe('signInPersona', () => {
  function fakeCognito(tenantId = 't-1') {
    const calls: Array<{ action: string; body: any }> = []
    const tokens = {
      IdToken: jwt({ ...testClaims(lib.personaEmail('teacher')), 'custom:tenantId': tenantId }),
      AccessToken: jwt({ username: 'user-1' }),
      RefreshToken: 'refresh',
    }
    const fetchImpl = async (_url: string, init: any) => {
      const action = init.headers['X-Amz-Target'].split('.').pop()
      const body = JSON.parse(init.body)
      calls.push({ action, body })
      const reply = (status: number, json: unknown) => ({ ok: status < 300, status, json: async () => json })
      if (action === 'InitiateAuth') {
        const final = await lib.derivePassword(SEED, 'teacher')
        if (body.AuthParameters.PASSWORD === final) return reply(400, { __type: 'NotAuthorizedException', message: 'Incorrect' })
        return reply(200, { ChallengeName: 'NEW_PASSWORD_REQUIRED', Session: 's', ChallengeParameters: { USER_ID_FOR_SRP: 'user-1' } })
      }
      return reply(200, { AuthenticationResult: tokens })
    }
    return { calls, fetchImpl, tokens }
  }

  it('falls back to the temporary password once and sets the final one', async () => {
    const { calls, fetchImpl, tokens } = fakeCognito()
    const result = await lib.signInPersona(lib.parseBundle(BUNDLE), 'teacher', { fetchImpl, allowedHashes: [await lib.tenantIdHash('t-1')] })
    expect(result).toBe(tokens)
    expect(calls.map((c) => c.action)).toEqual(['InitiateAuth', 'InitiateAuth', 'RespondToAuthChallenge'])
    expect(calls[1].body.AuthParameters.PASSWORD).toBe(await lib.derivePassword(SEED, 'teacher', 'temporary'))
    expect(calls[2].body.ChallengeResponses.NEW_PASSWORD).toBe(await lib.derivePassword(SEED, 'teacher'))
  })

  it('refuses tokens from a tenant that is not a test tenant', async () => {
    const { fetchImpl } = fakeCognito('t-other')
    await expect(lib.signInPersona(lib.parseBundle(BUNDLE), 'teacher', { fetchImpl, allowedHashes: [await lib.tenantIdHash('t-1')] })).rejects.toThrow(/Refused/)
  })
})

describe('browser session', () => {
  it('writes the Amplify v6 keys for every origin', () => {
    const result = { IdToken: 'id', AccessToken: jwt({ username: 'u-9' }), RefreshToken: 'r' }
    const state = lib.storageStateFor(['https://edforge.app', 'https://x.vercel.app'], 'cid', result)
    expect(state.origins).toHaveLength(2)
    const names = state.origins[0].localStorage.map((e: { name: string }) => e.name)
    expect(names).toEqual([
      'CognitoIdentityServiceProvider.cid.LastAuthUser',
      'CognitoIdentityServiceProvider.cid.u-9.accessToken',
      'CognitoIdentityServiceProvider.cid.u-9.idToken',
      'CognitoIdentityServiceProvider.cid.u-9.clockDrift',
      'CognitoIdentityServiceProvider.cid.u-9.refreshToken',
    ])
  })
})

describe('enrolTotp', () => {
  it('hands back the secret when a step after enrolment fails', async () => {
    const fetchImpl = async (_url: string, init: any) => {
      const action = String(init.headers['X-Amz-Target']).split('.').pop()
      if (action === 'AssociateSoftwareToken') return new Response(JSON.stringify({ SecretCode: 'JBSWY3DPEHPK3PXP' }))
      if (action === 'VerifySoftwareToken') return new Response(JSON.stringify({ Status: 'SUCCESS' }))
      return new Response(JSON.stringify({ __type: 'InternalErrorException', message: 'boom' }), { status: 500 })
    }
    const err: any = await lib.enrolTotp('ap-south-1', 'access', fetchImpl as any).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(lib.CognitoError)
    expect(err.totpSecret).toBe('JBSWY3DPEHPK3PXP')
  })
})

describe('bootstrap snippet', () => {
  it('compiles as one page script and only returns status text', () => {
    const snippet = execFileSync(process.execPath, [resolve(process.cwd(), 'scripts/test-personas/bootstrap-snippet.mjs')], { encoding: 'utf8' })
    expect(() => new Script(snippet)).not.toThrow()
    expect(snippet).not.toMatch(/^\s*export /m)
    expect(snippet).not.toMatch(/return bundle|console\.log\(bundle/)
  })
})

describe('provisionPersonas (dry run)', () => {
  it('plans every missing persona at the named school and writes nothing', async () => {
    // @ts-expect-error plain ESM script without types
    const { provisionPersonas } = await import('./provision-core.mjs')
    const calls: string[] = []
    const call = async (method: string, path: string) => {
      calls.push(`${method} ${path.split('?')[0]}`)
      if (path === '/schools') return { items: [{ schoolId: 's-1', schoolCode: 'QASARAS' }] }
      if (path.startsWith('/users?search=')) return { items: [] }
      throw new Error(`unexpected ${method} ${path}`)
    }
    const results = await provisionPersonas({ bundle: lib.parseBundle(BUNDLE), call, dryRun: true })
    expect(Object.keys(results)).toEqual(Object.keys(lib.PERSONAS).filter((p) => p !== 'admin'))
    expect(Object.values(results).every((r) => r === 'would create')).toBe(true)
    expect(calls.every((c) => c.startsWith('GET '))).toBe(true)
  })
})

describe('vercel preview bypass', () => {
  it('only treats *.vercel.app as a protected preview', () => {
    expect(lib.isVercelPreview('https://edforge-saas-frontend-git-x.vercel.app')).toBe(true)
    expect(lib.isVercelPreview('https://edforge.app')).toBe(false)
    expect(lib.isVercelPreview('https://vercel.app.example.com')).toBe(false)
  })

  it('asks Vercel for a cross-site bypass cookie', () => {
    expect(lib.vercelBypassHeaders('s3cret')).toEqual({ 'x-vercel-protection-bypass': 's3cret', 'x-vercel-set-bypass-cookie': 'samesitenone' })
  })

  it('turns the Set-Cookie answer into a Playwright cookie for the preview host', () => {
    const [cookie] = lib.cookiesFromSetCookie(
      ['_vercel_jwt=abc.def=; Path=/; Max-Age=3600; Secure; HttpOnly; SameSite=None'],
      'https://p.vercel.app',
    )
    expect(cookie).toMatchObject({ name: '_vercel_jwt', value: 'abc.def=', domain: 'p.vercel.app', path: '/', httpOnly: true, secure: true, sameSite: 'None' })
    expect(cookie.expires).toBeGreaterThan(Date.now() / 1000)
  })
})

describe('previewCookies', () => {
  it('needs no secret and makes no request when the project has no Vercel protection', async () => {
    // @ts-expect-error plain ESM script without types
    const { previewCookies } = await import('./node.mjs')
    const real = globalThis.fetch
    let called = false
    globalThis.fetch = (async () => {
      called = true
      throw new Error('no network')
    }) as typeof fetch
    try {
      await expect(previewCookies('https://p.vercel.app', {})).resolves.toEqual([])
      await expect(previewCookies('https://edforge.app', { VERCEL_AUTOMATION_BYPASS_SECRET: 's' })).resolves.toEqual([])
      expect(called).toBe(false)
    } finally {
      globalThis.fetch = real
    }
  })
})

describe('account generations (reset)', () => {
  it('round-trips a generation bundle and keeps the first-generation format readable', () => {
    const v2 = lib.formatBundle({ generation: 'g1765670400', region: 'ap-south-1', clientId: 'abc123client', seed: SEED, totpSecret: 'ABC' })
    expect(v2.startsWith('edfp2.g1765670400.')).toBe(true)
    expect(lib.parseBundle(v2)).toMatchObject({ generation: 'g1765670400', totpSecret: 'ABC' })
    expect(lib.parseBundle(BUNDLE).generation).toBe('')
    expect(() => lib.parseBundle(v2.replace('g1765670400', 'G!'))).toThrow(/generation/)
  })

  it('gives each generation its own persona addresses under the agent prefix', () => {
    expect(lib.personaEmail('teacher')).toBe('success+edf-agent-teacher@simulator.amazonses.com')
    expect(lib.personaEmail('teacher', 'g1')).toBe('success+edf-agent-g1-teacher@simulator.amazonses.com')
    expect(lib.newGeneration(1_765_670_400_000)).toBe('g1765670400')
  })

  it('deactivates only agent accounts from other generations', async () => {
    // @ts-expect-error plain ESM script without types
    const { retireOldGenerations } = await import('./provision-core.mjs')
    const bundle = lib.parseBundle(lib.formatBundle({ generation: 'g2', region: 'ap-south-1', clientId: 'abc123client', seed: SEED }))
    const users = [
      { userId: 'old-admin', email: lib.personaEmail('admin'), status: 'active' },
      { userId: 'old-teacher', email: lib.personaEmail('teacher'), status: 'pending' },
      { userId: 'gone', email: lib.personaEmail('nurse'), status: 'inactive' },
      { userId: 'new-admin', email: lib.personaEmail('admin', 'g2'), status: 'active' },
      { userId: 'person', email: 'edf-agent-fan@example.com', status: 'active' },
    ]
    const patched: string[] = []
    const call = async (method: string, path: string, body?: { status: string }) => {
      if (method === 'GET') return { items: users }
      expect(body).toEqual({ status: 'inactive' })
      patched.push(path)
      return {}
    }
    expect(await retireOldGenerations({ bundle, call })).toBe(2)
    expect(patched).toEqual(['/users/old-admin', '/users/old-teacher'])
  })
})
