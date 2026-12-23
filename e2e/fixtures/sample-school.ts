/**
 * The US sample school as an e2e mock layer (G-4): Alder Ridge School, the school the approved
 * design draws, from the fixture generated from the design's data file.
 *
 *   await mockSampleSchool(page, { persona: 'admin' })
 *
 * The signed-in person is the persona's record (Rachel Bennett, Claire Greene, Sarah Carter, ...),
 * the tenant is GENERIC with US regional settings, the school list is Alder Ridge and the
 * organization's other schools, and the page's clock is frozen at 10:48 AM Mountain time on
 * Wednesday, February 10, 2027. The sample school's handlers answer first; a request they don't
 * answer falls through to mockShellApi.
 */

import type { Page } from '@playwright/test'
import { SAMPLE, samplePersona, schoolDto, workspaceSettingsDto } from '../../test-utils/fixtures/sample-school'
import { sampleSchoolHandlers } from '../../test-utils/mocks/sample-school'
import { serveHandlers } from './msw-route'

const json = (body: unknown) => ({ contentType: 'application/json', body: JSON.stringify(body) })
const gets = (page: Page, glob: string, body: () => unknown) => page.route(glob, (route) => (route.request().method() === 'GET' ? route.fulfill(json(body())) : route.fallback()))

export async function mockSampleSchool(page: Page, opts: { persona: string }): Promise<void> {
  const p = samplePersona(opts.persona)
  const name = `${p.firstName} ${p.lastName}`
  const school = SAMPLE.school
  const role = p.sessionRole === 'TenantAdmin' ? 'Principal' : p.sessionRole

  await page.clock.setFixedTime(new Date(SAMPLE.now.iso))
  await serveHandlers(page, sampleSchoolHandlers(), { skip: (url) => /^\/api\/(users\/me(\/|$)|tenants\/[^/]+$|schools$)/.test(url.pathname) })

  await gets(page, '**/api/users/me', () => ({
    id: p.userId,
    email: p.staffId ? SAMPLE.staff.find((s) => s.id === p.staffId)!.email : `${p.firstName}.${p.lastName}@example.com`.toLowerCase(),
    name,
    displayName: name,
    firstName: p.firstName,
    lastName: p.lastName,
    tenantId: SAMPLE.tenant.id,
    tenantName: SAMPLE.tenant.name,
    globalRole: p.sessionRole === 'TenantAdmin' ? 'TenantAdmin' : 'StandardUser',
    assignments: [{ schoolId: school.id, schoolName: school.name, role }],
    ...(p.staffId ? { staffId: p.staffId } : {}),
    ...(p.id === 'parent' ? { childrenIds: SAMPLE.families.find((f) => f.guardians.some((g) => g.id === p.guardianId))!.studentIds } : {}),
    createdAt: `${SAMPLE.year.startDate}T08:00:00.000Z`,
    updatedAt: `${SAMPLE.year.startDate}T08:00:00.000Z`,
  }))
  await gets(page, '**/api/users/me/permissions**', () => ({
    userId: p.userId,
    globalRole: p.sessionRole === 'TenantAdmin' ? 'TenantAdmin' : 'StandardUser',
    isFullAccess: p.sessionRole === 'TenantAdmin',
    schools: [{ schoolId: school.id, schoolName: school.name, roles: [role], permissions: [] }],
    schoolPermissions: [],
  }))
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
