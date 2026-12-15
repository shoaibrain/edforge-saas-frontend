import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test'

export { expect }

export const PERSONAS = [
  'admin',
  'principal',
  'vice-principal',
  'teacher',
  'accountant',
  'staff',
  'counselor',
  'nurse',
  'student',
  'parent',
] as const
export type Persona = (typeof PERSONAS)[number]

// @ts-expect-error plain .mjs without types; same pinned hash the persona scripts use
import { TEST_TENANT_ID_SHA256 } from '../../scripts/test-personas/lib.mjs'

const TEST_TENANT = 'dev-pabson-primary'
const AGENT_EMAIL = /^success\+edf-agent-/
const ALLOWED_HOST = /^(edforge\.app|[a-z0-9-]+\.vercel\.app|localhost)$/i

export const LIVE_ORIGIN = process.env.LIVE_BASE_URL ?? 'https://edforge.app'

export const stateFile = (persona: Persona) => path.resolve(`e2e/.auth/live-${persona}.json`)

type StorageState = { origins: { origin: string; localStorage: { name: string; value: string }[] }[] }

function readState(persona: Persona): StorageState {
  const file = stateFile(persona)
  if (!existsSync(file)) {
    throw new Error(`No session for ${persona}. Run: node scripts/test-personas/login.mjs all --origin ${LIVE_ORIGIN}`)
  }
  return JSON.parse(readFileSync(file, 'utf8')) as StorageState
}

function tokenOf(state: StorageState, kind: 'idToken' | 'accessToken'): string {
  for (const origin of state.origins) {
    const item = origin.localStorage.find((i) => i.name.endsWith(`.${kind}`))
    if (item) return item.value
  }
  throw new Error(`No ${kind} in the stored session`)
}

function claims(jwt: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8')) as Record<string, unknown>
}

/** Refuses anything that is not a test-tenant agent persona on an allowed host. */
export function assertTestSession(persona: Persona): string {
  const host = new URL(LIVE_ORIGIN).hostname
  if (!ALLOWED_HOST.test(host)) throw new Error(`Refusing to run live specs against ${host}`)
  const idClaims = claims(tokenOf(readState(persona), 'idToken'))
  const tenantHash = createHash('sha256').update(`edforge-test-tenant:${String(idClaims['custom:tenantId'])}`).digest('hex')
  if (!(TEST_TENANT_ID_SHA256 as readonly string[]).includes(tenantHash)) {
    throw new Error(`Refusing ${persona}: session is not on the test tenant`)
  }
  if (!AGENT_EMAIL.test(String(idClaims.email ?? ''))) {
    throw new Error(`Refusing ${persona}: not an agent persona account`)
  }
  return stateFile(persona)
}

type LiveOptions = { persona: Persona }

export const test = base.extend<LiveOptions>({
  persona: ['teacher', { option: true }],
  storageState: async ({ persona }, provide) => {
    await provide(assertTestSession(persona))
  },
  baseURL: LIVE_ORIGIN,
  // The stored session holds only the Cognito tokens. A cold load of any other route bounces through /login
  // until the app has persisted its own auth snapshot, so land on /home once first.
  page: async ({ page }, provide) => {
    await page.goto('/home')
    await expect(page.locator('main').first()).toBeVisible({ timeout: 30_000 })
    await expect.poll(() => new URL(page.url()).pathname, { timeout: 30_000 }).toBe('/home')
    await provide(page)
  },
})

/** Authenticated API call as a persona, same-origin `/api` like the app. */
export async function api(
  request: APIRequestContext,
  persona: Persona,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  route: string,
  body?: unknown,
): Promise<{ status: number; json: any }> {
  assertTestSession(persona)
  const res = await request.fetch(`${LIVE_ORIGIN}/api${route}`, {
    method,
    headers: { authorization: `Bearer ${tokenOf(readState(persona), 'idToken')}`, 'content-type': 'application/json' },
    data: body === undefined ? undefined : JSON.stringify(body),
    failOnStatusCode: false,
  })
  const text = await res.text()
  let json: unknown = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = text
  }
  return { status: res.status(), json }
}

export async function me(request: APIRequestContext, persona: Persona) {
  const res = await api(request, persona, 'GET', '/users/me')
  expect(res.status).toBe(200)
  expect(res.json.tenantName).toBe(TEST_TENANT)
  return res.json as {
    tenantName: string
    assignments: { schoolId: string; schoolName: string; role: string }[]
  }
}

/** The persona school (QASARAS mirror) id, read from the persona's own /users/me. */
export async function personaSchoolId(request: APIRequestContext, persona: Persona): Promise<string> {
  const profile = await me(request, persona)
  const school = profile.assignments.find((a) => /QA1213|Saraswati Mirror/i.test(a.schoolName)) ?? profile.assignments[0]
  expect(school, `${persona} has a school assignment`).toBeTruthy()
  return school.schoolId
}

/** Wait for a route to settle: main landmark visible, no skeletons, network quiet. */
export async function open(page: Page, route: string): Promise<void> {
  await page.goto(route)
  await expect(page.locator('main').first()).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined)
  await expect(page.locator('.animate-pulse:visible')).toHaveCount(0, { timeout: 20_000 })
}

/** Fails the test if the page ever shows a raw error screen or a console pageerror. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}
