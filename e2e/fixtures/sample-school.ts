/**
 * The US sample school as an e2e mock layer (G-4): Alder Ridge School, the school the approved
 * design draws, from the fixture generated from the design's data file.
 *
 *   await mockSampleSchool(page, { persona: 'admin' })
 *
 * The signed-in person is the persona's record (Rachel Bennett, Claire Greene, Sarah Carter, ...)
 * in its own role: the organization admin is a TenantAdmin with no role at the school, the others
 * hold their one school role; 'visitor' is signed out. Pair it with test.use({ role }) of the
 * persona's sessionRole so the shell's own mock layer answers as the same role. The tenant is GENERIC with US regional settings, the school list is Alder Ridge and the
 * organization's other schools, and the page's clock is frozen at 10:48 AM Mountain time on
 * Wednesday, February 10, 2027. Each persona reads the school as the approved screens draw it for
 * that role, lists in the drawn order. The sample school's handlers answer first; a request they don't
 * answer falls through to mockShellApi.
 */

import type { Page } from '@playwright/test'
import { SAMPLE, schoolDto, sessionPermissions, sessionPersona, sessionProfile, workspaceSettingsDto } from '../../test-utils/fixtures/sample-school'
import { sampleSchoolHandlers } from '../../test-utils/mocks/sample-school'
import { serveHandlers } from './msw-route'
import { AUTH_STORAGE_KEY } from './role-data.mjs'

const json = (body: unknown) => ({ contentType: 'application/json', body: JSON.stringify(body) })
const gets = (page: Page, glob: string, body: () => unknown) => page.route(glob, (route) => (route.request().method() === 'GET' ? route.fulfill(json(body())) : route.fallback()))

/** The persona ids mockSampleSchool takes: every persona of the fixture, and the signed-out visitor. */
export const SAMPLE_PERSONA_IDS = [...SAMPLE.personas.map((p) => p.id), 'visitor'] as const

export async function mockSampleSchool(page: Page, opts: { persona: string; /** Another moment than the school's `now` (ISO): a state the design draws on another day. */ now?: string }): Promise<void> {
  const school = SAMPLE.school

  await page.clock.setFixedTime(new Date(opts.now ?? SAMPLE.now.iso))
  await serveHandlers(page, sampleSchoolHandlers({ persona: opts.persona, drawn: true }), { skip: (url) => /^\/api\/(users\/me(\/|$)|tenants\/[^/]+$|schools$)/.test(url.pathname) })

  if (opts.persona === 'visitor') {
    // Signed out: the seeded session is taken away before the app reads it.
    await page.addInitScript((key) => window.localStorage.removeItem(key), AUTH_STORAGE_KEY)
  } else {
    const { persona: p, globalRole } = sessionPersona(opts.persona)
    // The persona's own sign-in in place of the role fixture's E2E user, and Alder Ridge as the open school.
    await page.addInitScript(
      ([key, value]) => window.localStorage.setItem(key, value),
      [AUTH_STORAGE_KEY, JSON.stringify({ state: { user: { id: p.userId, tenantId: SAMPLE.tenant.id, globalRole }, isAuthenticated: true }, version: 0 })],
    )
    const app = (await page.context().cookies()).find((c) => c.name === 'edforge-app')
    if (app) {
      const value = JSON.parse(decodeURIComponent(app.value)) as { state: Record<string, unknown> }
      value.state = { ...value.state, activeSchoolId: school.id, activeSchoolStatus: 'active' }
      await page.context().addCookies([{ ...app, value: encodeURIComponent(JSON.stringify(value)) }])
    }
    const permissions = sessionPermissions(opts.persona)
    await gets(page, '**/api/users/me', () => sessionProfile(opts.persona))
    await page.route('**/api/users/me/permissions**', (route) =>
      route.request().method() !== 'GET'
        ? route.fallback()
        : permissions
          ? route.fulfill(json(permissions))
          : route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Not mocked' }) }),
    )
  }
  await gets(page, '**/api/tenants/*', () => ({
    id: SAMPLE.tenant.id,
    name: SAMPLE.tenant.name,
    subdomain: 'alderridge',
    archetype: SAMPLE.tenant.archetype,
    country: 'USA',
    tier: 'BASIC',
    createdAt: `${SAMPLE.year.startDate}T08:00:00.000Z`,
    schools: [school.id, ...SAMPLE.otherSchools.map((o) => o.id)],
    activeSchoolYear: SAMPLE.year.id,
  }))
  await gets(page, '**/api/tenants/*/settings**', workspaceSettingsDto)
  await gets(page, '**/api/schools?**', () => ({
    items: [
      schoolDto(),
      ...SAMPLE.otherSchools.map((o) => ({ ...schoolDto(), schoolId: o.id, schoolCode: o.mark, name: o.name, shortName: o.name, address: { street1: o.town, city: o.town, state: school.address.state, zipCode: school.address.zipCode, country: 'USA' }, studentCount: undefined, staffCount: undefined, teacherCount: undefined })),
    ],
    hasMore: false,
  }))
}
