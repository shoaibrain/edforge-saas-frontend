/**
 * Agent persona logins for the TEST tenant (works in Node 20+ and in a browser page).
 *
 * One secret, the bundle `edfp2.<generation>.<region>.<clientId>.<seed>.<totp>`
 * (or the older `edfp1.<region>.<clientId>.<seed>.<totp>`), stands for
 * every persona: each password is derived from the seed, so adding a persona
 * never adds a secret. The bundle lives only in EDFORGE_TEST_PERSONAS.
 *
 * Nothing here prints or returns a password, and every sign-in is refused
 * unless its ID token names an allowed test tenant.
 */

export const TEST_TENANTS = Object.freeze(['dev-pabson-primary'])
/**
 * SHA-256 of `edforge-test-tenant:<tenantId>` for each allowed test tenant. The
 * ID itself stays out of the repo; accounts made through the API carry no
 * `custom:tenantName` claim, so the tenant id is what the guard checks.
 */
export const TEST_TENANT_ID_SHA256 = Object.freeze(['b777e84d274d23de9281603cef456df96ef77776dfccf41582ee3e514c67a407'])
export const EMAIL_PREFIX = 'success+edf-agent-'
const EMAIL_DOMAIN = '@simulator.amazonses.com'

/**
 * `schoolRole` is the ABAC role the account must hold at the test school;
 * `staffRole` makes POST /users create a linked staff record too.
 */
export const PERSONAS = Object.freeze({
  admin: { kind: 'admin', firstName: 'Agent', lastName: 'Admin' },
  principal: { kind: 'user', staffRole: 'principal', schoolRole: 'Principal', firstName: 'Agent', lastName: 'Principal' },
  'vice-principal': { kind: 'user', staffRole: 'vice_principal', schoolRole: 'VicePrincipal', firstName: 'Agent', lastName: 'ViceP' },
  teacher: { kind: 'user', staffRole: 'teacher', schoolRole: 'Teacher', firstName: 'Agent', lastName: 'Teacher' },
  accountant: { kind: 'user', schoolRole: 'Accountant', firstName: 'Agent', lastName: 'Accountant' },
  staff: { kind: 'user', staffRole: 'admin_staff', schoolRole: 'Staff', firstName: 'Agent', lastName: 'Staff' },
  counselor: { kind: 'user', staffRole: 'counselor', schoolRole: 'Counselor', firstName: 'Agent', lastName: 'Counselor' },
  nurse: { kind: 'user', staffRole: 'nurse', schoolRole: 'Nurse', firstName: 'Agent', lastName: 'Nurse' },
  student: { kind: 'student', schoolRole: 'Student', firstName: 'Agent', lastName: 'Student' },
  parent: { kind: 'parent', schoolRole: 'Parent', firstName: 'Agent', lastName: 'Parent' },
})

/** A reset makes a new generation of accounts; the first generation has none. */
export const personaEmail = (persona, generation = '') => `${EMAIL_PREFIX}${generation ? `${generation}-` : ''}${persona}${EMAIL_DOMAIN}`

/** A short, sortable tag for a new generation of accounts, e.g. `g1734131234`. */
export const newGeneration = (nowMs = Date.now()) => `g${Math.floor(nowMs / 1000)}`

export function assertPersona(persona) {
  if (!Object.hasOwn(PERSONAS, persona)) {
    throw new Error(`Unknown persona "${persona}". Known: ${Object.keys(PERSONAS).join(', ')}`)
  }
}

// ---------------------------------------------------------------------------
// Encoding helpers
// ---------------------------------------------------------------------------

const enc = new TextEncoder()

export function b64urlEncode(bytes) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlDecode(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4)
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

export function base32Decode(text) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const clean = text.toUpperCase().replace(/=+$/, '').replace(/\s/g, '')
  let bits = 0
  let value = 0
  const out = []
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch)
    if (idx < 0) throw new Error('TOTP secret is not base32')
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Uint8Array.from(out)
}

export function decodeJwt(token) {
  const part = token.split('.')[1]
  if (!part) throw new Error('Not a JWT')
  return JSON.parse(new TextDecoder().decode(b64urlDecode(part)))
}

async function hmac(hash, keyBytes, message) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, typeof message === 'string' ? enc.encode(message) : message))
}

// ---------------------------------------------------------------------------
// Bundle, passwords, TOTP
// ---------------------------------------------------------------------------

export function formatBundle({ generation = '', region, clientId, seed, totpSecret = '' }) {
  return generation ? ['edfp2', generation, region, clientId, seed, totpSecret].join('.') : ['edfp1', region, clientId, seed, totpSecret].join('.')
}

export function parseBundle(text) {
  let parts = (text ?? '').trim().split('.')
  let generation = ''
  if (parts.length === 6 && parts[0] === 'edfp2') {
    generation = parts[1]
    if (!/^g[0-9a-z]+$/.test(generation)) throw new Error('Bundle generation is malformed')
    parts = ['edfp1', ...parts.slice(2)]
  }
  if (parts.length !== 5 || parts[0] !== 'edfp1') {
    throw new Error('EDFORGE_TEST_PERSONAS is missing or malformed (expected edfp2.<generation>.<region>.<clientId>.<seed>.<totp>)')
  }
  const [, region, clientId, seed, totpSecret] = parts
  if (!/^[a-z]{2}-[a-z]+-\d$/.test(region)) throw new Error('Bundle region is malformed')
  if (!/^[a-z0-9]+$/i.test(clientId)) throw new Error('Bundle client id is malformed')
  let seedBytes
  try {
    seedBytes = b64urlDecode(seed)
  } catch {
    throw new Error('Bundle seed is not base64url')
  }
  if (seedBytes.length < 32) throw new Error('Bundle seed is shorter than 32 bytes')
  return { generation, region, clientId, seed, totpSecret }
}

/** The four fixed characters satisfy the pool's upper/lower/digit/symbol policy. */
export async function derivePassword(seed, persona, purpose = 'final') {
  assertPersona(persona)
  const mac = await hmac('SHA-256', b64urlDecode(seed), `edforge-test-persona:${purpose}:${persona}`)
  return `Ag7!${b64urlEncode(mac).slice(0, 32)}`
}

/** RFC 6238 TOTP, SHA-1, 6 digits, 30 s steps. */
export async function totp(secretBase32, timeMs = Date.now()) {
  const counter = Math.floor(timeMs / 1000 / 30)
  const msg = new Uint8Array(8)
  let c = counter
  for (let i = 7; i >= 0; i--) {
    msg[i] = c & 0xff
    c = Math.floor(c / 256)
  }
  const mac = await hmac('SHA-1', base32Decode(secretBase32), msg)
  const offset = mac[mac.length - 1] & 0x0f
  const code = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3]
  return String(code % 1_000_000).padStart(6, '0')
}

export function randomSeed() {
  return b64urlEncode(crypto.getRandomValues(new Uint8Array(32)))
}

// ---------------------------------------------------------------------------
// Tenant guard
// ---------------------------------------------------------------------------

export async function tenantIdHash(tenantId) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`edforge-test-tenant:${tenantId}`)))
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Throws unless the ID token belongs to an allowed test tenant. Never echoes the token. */
export async function assertTestTenant(idToken, { requireAgentEmail = true, allowedHashes = TEST_TENANT_ID_SHA256 } = {}) {
  const claims = decodeJwt(idToken)
  const tenantId = claims['custom:tenantId']
  if (!tenantId || !allowedHashes.includes(await tenantIdHash(tenantId))) {
    throw new Error('Refused: this login does not belong to an allowed test tenant')
  }
  const tenantName = claims['custom:tenantName']
  if (tenantName !== undefined && !TEST_TENANTS.includes(tenantName)) {
    throw new Error(`Refused: this login names tenant "${tenantName}", not a test tenant`)
  }
  if (requireAgentEmail && !String(claims.email ?? '').startsWith(EMAIL_PREFIX)) {
    throw new Error('Refused: this login is not an agent persona account')
  }
  return claims
}

// ---------------------------------------------------------------------------
// Cognito (public client calls; no AWS credentials)
// ---------------------------------------------------------------------------

export class CognitoError extends Error {
  constructor(type, message) {
    super(`${type}: ${message}`)
    this.type = type
  }
}

export async function cognito(region, action, body, fetchImpl = fetch) {
  const res = await fetchImpl(`https://cognito-idp.${region}.amazonaws.com/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}`,
    },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    const type = String(json.__type ?? `HTTP ${res.status}`).split('#').pop()
    throw new CognitoError(type, json.message ?? 'Cognito request failed')
  }
  return json
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * USER_PASSWORD_AUTH, answering NEW_PASSWORD_REQUIRED (first sign-in with the
 * temporary password) and SOFTWARE_TOKEN_MFA (the admin's authenticator).
 */
export async function signIn({ region, clientId, username, password, newPassword, totpSecret, fetchImpl = fetch, retried = false }) {
  let step = await cognito(
    region,
    'InitiateAuth',
    { AuthFlow: 'USER_PASSWORD_AUTH', ClientId: clientId, AuthParameters: { USERNAME: username, PASSWORD: password } },
    fetchImpl,
  )
  for (let i = 0; i < 3 && step.ChallengeName; i++) {
    const user = step.ChallengeParameters?.USER_ID_FOR_SRP ?? username
    if (step.ChallengeName === 'NEW_PASSWORD_REQUIRED') {
      if (!newPassword) throw new Error('Account still has its temporary password; run provision first')
      step = await cognito(
        region,
        'RespondToAuthChallenge',
        { ClientId: clientId, ChallengeName: 'NEW_PASSWORD_REQUIRED', Session: step.Session, ChallengeResponses: { USERNAME: user, NEW_PASSWORD: newPassword } },
        fetchImpl,
      )
    } else if (step.ChallengeName === 'SOFTWARE_TOKEN_MFA') {
      if (!totpSecret) throw new Error('Account asks for an authenticator code but the bundle has no TOTP secret')
      const answer = (code) =>
        cognito(
          region,
          'RespondToAuthChallenge',
          { ClientId: clientId, ChallengeName: 'SOFTWARE_TOKEN_MFA', Session: step.Session, ChallengeResponses: { USERNAME: user, SOFTWARE_TOKEN_MFA_CODE: code } },
          fetchImpl,
        )
      try {
        step = await answer(await totp(totpSecret))
      } catch (err) {
        // A code is accepted once; a second sign-in in the same 30 s window waits for the next one.
        if (retried || !(err instanceof CognitoError) || !/ExpiredCode|CodeMismatch/.test(err.type)) throw err
        await sleep(30_000 - (Date.now() % 30_000) + 1_000)
        return signIn({ region, clientId, username, password: newPassword ?? password, totpSecret, fetchImpl, retried: true })
      }
    } else {
      throw new Error(`Unsupported Cognito challenge ${step.ChallengeName}`)
    }
  }
  const result = step.AuthenticationResult
  if (!result?.IdToken) throw new Error('Cognito returned no tokens')
  return result
}

/**
 * Sign a persona in: the final password first, then (first use) the temporary
 * one, which is replaced with the final password.
 */
export async function signInPersona(bundle, persona, { fetchImpl = fetch, allowedHashes } = {}) {
  assertPersona(persona)
  const username = personaEmail(persona, bundle.generation)
  const finalPassword = await derivePassword(bundle.seed, persona, 'final')
  const totpSecret = persona === 'admin' ? bundle.totpSecret || undefined : undefined
  let result
  try {
    result = await signIn({ region: bundle.region, clientId: bundle.clientId, username, password: finalPassword, totpSecret, fetchImpl })
  } catch (err) {
    if (!(err instanceof CognitoError) || err.type !== 'NotAuthorizedException') throw err
    const temporary = await derivePassword(bundle.seed, persona, 'temporary')
    result = await signIn({ region: bundle.region, clientId: bundle.clientId, username, password: temporary, newPassword: finalPassword, totpSecret, fetchImpl })
  }
  await assertTestTenant(result.IdToken, allowedHashes ? { allowedHashes } : {})
  return result
}

/**
 * Enrol the signed-in user's authenticator app; returns the base32 secret.
 * If a step after AssociateSoftwareToken fails, the thrown error carries the
 * secret as `totpSecret`: the authenticator may already be on, and without the
 * secret the account could never sign in again.
 */
export async function enrolTotp(region, accessToken, fetchImpl = fetch) {
  const { SecretCode } = await cognito(region, 'AssociateSoftwareToken', { AccessToken: accessToken }, fetchImpl)
  const verify = async () =>
    cognito(region, 'VerifySoftwareToken', { AccessToken: accessToken, UserCode: await totp(SecretCode), FriendlyDeviceName: 'edforge-agent' }, fetchImpl)
  try {
    try {
      await verify()
    } catch {
      await sleep(30_000 - (Date.now() % 30_000) + 1_000)
      await verify()
    }
    await cognito(
      region,
      'SetUserMFAPreference',
      { AccessToken: accessToken, SoftwareTokenMfaSettings: { Enabled: true, PreferredMfa: true } },
      fetchImpl,
    )
  } catch (err) {
    err.totpSecret = SecretCode
    throw err
  }
  return SecretCode
}

// ---------------------------------------------------------------------------
// Browser session (Amplify v6 token storage)
// ---------------------------------------------------------------------------

/** Playwright storageState that the app's Amplify reads as a signed-in session. */
export function storageStateFor(origins, clientId, result) {
  const username = decodeJwt(result.AccessToken).username
  const prefix = `CognitoIdentityServiceProvider.${clientId}`
  const localStorage = [
    { name: `${prefix}.LastAuthUser`, value: username },
    { name: `${prefix}.${username}.accessToken`, value: result.AccessToken },
    { name: `${prefix}.${username}.idToken`, value: result.IdToken },
    { name: `${prefix}.${username}.clockDrift`, value: '0' },
  ]
  if (result.RefreshToken) localStorage.push({ name: `${prefix}.${username}.refreshToken`, value: result.RefreshToken })
  return { cookies: [], origins: origins.map((origin) => ({ origin, localStorage })) }
}

// ---------------------------------------------------------------------------
// Vercel preview protection (Protection Bypass for Automation)
// ---------------------------------------------------------------------------

export const isVercelPreview = (origin) => /\.vercel\.app$/i.test(new URL(origin).hostname)

/** Headers that let a request past a protected preview and ask Vercel for its bypass cookie. */
export const vercelBypassHeaders = (secret) => ({
  'x-vercel-protection-bypass': secret,
  'x-vercel-set-bypass-cookie': 'samesitenone',
})

/** Playwright cookies from Set-Cookie headers, scoped to the origin's host. */
export function cookiesFromSetCookie(setCookies, origin) {
  const host = new URL(origin).hostname
  return setCookies.map((line) => {
    const [pair, ...attrs] = line.split(';').map((s) => s.trim())
    const eq = pair.indexOf('=')
    const cookie = { name: pair.slice(0, eq), value: pair.slice(eq + 1), domain: host, path: '/', expires: -1, httpOnly: false, secure: true, sameSite: 'Lax' }
    for (const attr of attrs) {
      const [k, v = ''] = attr.split('=')
      const key = k.toLowerCase()
      if (key === 'path') cookie.path = v || '/'
      else if (key === 'httponly') cookie.httpOnly = true
      else if (key === 'secure') cookie.secure = true
      else if (key === 'samesite') cookie.sameSite = /^none$/i.test(v) ? 'None' : /^strict$/i.test(v) ? 'Strict' : 'Lax'
      else if (key === 'max-age') cookie.expires = Math.floor(Date.now() / 1000) + Number(v)
      else if (key === 'expires' && cookie.expires === -1) cookie.expires = Math.floor(Date.parse(v) / 1000)
    }
    return cookie
  })
}
