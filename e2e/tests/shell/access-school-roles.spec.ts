// spec: uat-live F-L7. A long school name never squeezes a school role into a
// tall pill, and the list still fits its column.
// seed: e2e/tests/seed.spec.ts

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'

const SCHOOL = { schoolId: '33333333-3333-4333-8333-333333333333', name: 'Sample Higher Secondary Boarding School', status: 'active' }

const account = {
  userId: 'user-1',
  email: 'christopher.admin@school.example',
  firstName: 'Christopher',
  lastName: 'Administrator',
  globalRole: 'TenantUser',
  status: 'active',
  accountStatus: 'active',
  schoolRoles: [{ schoolId: SCHOOL.schoolId, roles: ['Principal', 'Teacher'] }],
  createdAt: '2026-11-01T06:00:00.000Z',
  updatedAt: '2026-11-01T06:00:00.000Z',
}

test.describe('Users & access school roles', () => {
  for (const width of [1440, 1180, 1024]) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test(`each role stays at most two lines at ${width} px, ${colorScheme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 })
        await page.emulateMedia({ colorScheme })
        await mockPeopleApi(page)
        await page.route(/\/api\/schools(\?.*)?$/, (r) => r.fulfill({ json: { items: [SCHOOL] } }))
        await page.route('**/api/users?**', (r) => r.fulfill({ json: { items: [account], hasMore: false } }))
        await page.goto('/settings/organization/access')
        const chips = page.locator('tbody').getByText(/Boarding School ·/)
        await expect(chips).toHaveCount(2)
        for (const chip of await chips.all()) expect((await chip.boundingBox())!.height).toBeLessThanOrEqual(44)
        const spill = await page.locator('table').evaluate((t) => t.getBoundingClientRect().right - t.closest('main')!.getBoundingClientRect().right)
        expect(spill).toBeLessThanOrEqual(1)
      })
    }
  }
})

for (const width of [1394, 1180, 1024]) {
  test(`a long email never pushes a column out of reach at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await mockPeopleApi(page)
    const long = { ...account, email: 'simulator.vice.principal.secondary.account@school.example' }
    await page.route(/\/api\/schools(\?.*)?$/, (r) => r.fulfill({ json: { items: [SCHOOL] } }))
    await page.route('**/api/users?**', (r) => r.fulfill({ json: { items: [long], hasMore: false } }))
    await page.goto('/settings/organization/access')
    await expect(page.locator('tbody').getByText(/Boarding School ·/)).toHaveCount(2)
    const spill = await page.locator('table').evaluate((t) => t.getBoundingClientRect().right - t.closest('main')!.getBoundingClientRect().right)
    const columns = await page.locator('thead th').evaluateAll((h) => h.map((x) => `${x.textContent} ${Math.round(x.getBoundingClientRect().width)}`))
    console.log(`[access ${width}] spill ${Math.round(spill)}: ${columns.join(', ')}`)
    expect(spill).toBeLessThanOrEqual(1)
  })
}

for (const width of [1180, 1024]) {
  test(`every column stays in reach at ${width} px with the sidebar open`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('edforge-sidebar', JSON.stringify({ state: { collapsed: false }, version: 0 })))
    await page.setViewportSize({ width, height: 800 })
    await mockPeopleApi(page)
    const long = { ...account, firstName: 'Christopher Alexander', email: 'simulator.vice.principal.secondary.account@school.example', schoolRoles: [{ schoolId: SCHOOL.schoolId, roles: ['VicePrincipal', 'Teacher'] }] }
    const lapsed = { ...long, userId: 'user-2', accountStatus: 'expired', lastInvitedAt: '2026-10-01T06:00:00.000Z' }
    await page.route(/\/api\/schools(\?.*)?$/, (r) => r.fulfill({ json: { items: [SCHOOL] } }))
    await page.route('**/api/users?**', (r) => r.fulfill({ json: { items: [long, lapsed], hasMore: false } }))
    await page.goto('/settings/organization/access')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true }).getByText('Settings', { exact: true })).toBeVisible()
    await expect(page.locator('tbody').getByRole('button', { name: 'New invite' })).toBeVisible()
    const spill = await page.locator('table').evaluate((t) => t.getBoundingClientRect().right - t.closest('main')!.getBoundingClientRect().right)
    expect(spill).toBeLessThanOrEqual(1)
  })
}

test('the phone row ends a long last-seen line with an ellipsis', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockPeopleApi(page)
  const never = { ...account, lastLoginAt: undefined, lastSeenAt: undefined }
  await page.route('**/api/users?**', (r) => r.fulfill({ json: { items: [never], hasMore: false } }))
  await page.goto('/settings/organization/access')
  const line = page.getByText('Hasn\'t opened EdForge yet')
  await expect(line).toBeVisible()
  await expect(line).toHaveCSS('text-overflow', 'ellipsis')
})
