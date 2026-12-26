import { test, expect } from '../fixtures/test'
import { E2E_TENANT } from '../fixtures/role-data.mjs'

test.use({ role: 'TenantAdmin', timezoneId: 'Europe/London' })

test('a self-signed school with no country reaches Today from the first-run wizard', async ({ page, captured }) => {
  const settings: Record<string, unknown> = {
    regional: {
      defaultCurrency: 'USD', defaultTimezone: 'America/New_York', defaultCalendarSystem: 'gregorian',
      defaultLocale: 'en-US', defaultNumberFormat: 'international', defaultWeekStartsOn: 'sunday',
    },
    lockHolders: [],
  }
  const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}`, (r) =>
    r.fulfill(json({ id: E2E_TENANT.tenantId, name: 'Alder Ridge School', archetype: 'GENERIC', tier: 'BASIC', schools: [] })))
  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}/settings**`, (r) => r.fulfill(json(settings)))
  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}/settings/confirm`, (r) => {
    settings.workspaceConfirmedAt = '2026-12-25T00:00:00.000Z'
    return r.fulfill(json({ confirmed: true, workspaceConfirmedAt: settings.workspaceConfirmedAt }))
  })
  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}/onboarding/complete`, (r) => {
    settings.onboardingCompletedAt = '2026-12-25T00:00:00.000Z'
    return r.fulfill(json({ completed: true, onboardingCompletedAt: settings.onboardingCompletedAt }))
  })
  await page.route('**/api/schools', (r) => r.fulfill(json({ schoolId: 'school-new', id: 'school-new', name: 'Alder Ridge School' })))
  await page.route('**/api/schools/*/academic-years', (r) => r.fulfill(json({ yearId: 'year-new', id: 'year-new', name: '2025-2026' })))
  await page.route('**/api/schools?**', (r) => r.fulfill(json({ items: [], hasMore: false })))
  const shot = (n: string) => page.screenshot({ path: `/tmp/walk/${n}.png` })

  await page.goto('/')
  await page.getByRole('button', { name: 'Get Started' }).click()
  await shot('1-profile')
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await shot('2-workspace')
  // The device's time zone is offered, and the currency can be changed before both lock.
  await expect(page.getByText('once a school year opens')).toBeVisible()
  await page.getByRole('combobox', { name: 'Currency' }).selectOption('INR')
  await shot('2-workspace')
  const saved = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().endsWith('/settings'))
  await page.getByRole('button', { name: 'Confirm & Continue' }).click()
  expect((await saved).postDataJSON()).toEqual({ regional: { defaultCurrency: 'INR', defaultTimezone: 'Europe/London' } })
  await page.waitForTimeout(2500)
  await shot('3-after-confirm')
  console.log('URL', page.url(), captured.writes.map((w) => `${w.method} ${new URL(w.url).pathname}`))
  await expect(page.getByRole('heading', { name: 'Create Your First School' })).toBeVisible()
  // A reload part-way stays in the wizard.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Create Your First School' })).toBeVisible()
  await page.getByPlaceholder('e.g. Sunrise Academy').fill('Alder Ridge School')
  await shot('4-school')
  await page.getByRole('button', { name: 'Create School' }).click()
  await expect(page.getByRole('heading', { name: 'Academic Year' })).toBeVisible()
  await page.getByLabel('Year Name').fill('2026-2027')
  await page.getByLabel('Start Date').fill('2026-08-20')
  await page.getByLabel('End Date').fill('2027-06-10')
  await shot('5-year')
  await page.getByRole('button', { name: 'Create Year' }).click()
  await expect(page.getByRole('heading', { name: 'Invite Your Team' })).toBeVisible()
  await shot('6-invite')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('button', { name: 'Go to Dashboard' })).toBeEnabled()
  await shot('7-done')
  await page.getByRole('button', { name: 'Go to Dashboard' }).click()
  await expect(page).toHaveURL(/\/home$/)
})

test('an admin who confirmed the workspace and has no school comes back to the school step', async ({ page }) => {
  const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}/settings**`, (r) =>
    r.fulfill(json({ workspaceConfirmedAt: '2026-12-24T00:00:00.000Z', regional: { defaultCurrency: 'USD', defaultTimezone: 'America/New_York', defaultCalendarSystem: 'gregorian' }, lockHolders: [] })))
  await page.route('**/api/schools?**', (r) => r.fulfill(json({ items: [], hasMore: false })))
  await page.goto('/home')
  await expect(page).toHaveURL(/\/onboarding$/)
  await expect(page.getByRole('heading', { name: 'Create Your First School' })).toBeVisible()
})

test('a failed schools read never sends an admin with a school to the wizard', async ({ page }) => {
  const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}/settings**`, (r) =>
    r.fulfill(json({ workspaceConfirmedAt: '2026-12-24T00:00:00.000Z', regional: { defaultCurrency: 'USD', defaultTimezone: 'America/New_York', defaultCalendarSystem: 'gregorian' }, lockHolders: [] })))
  let reads = 0
  await page.route('**/api/schools?**', async (r) => {
    reads += 1
    if (reads === 1) return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
    await new Promise((done) => setTimeout(done, 3000))
    return r.fulfill(json({ items: [{ schoolId: E2E_TENANT.schoolId, name: E2E_TENANT.schoolName, status: 'active' }], hasMore: false }))
  })
  await page.goto('/home')
  await expect.poll(() => reads, { timeout: 15000 }).toBeGreaterThan(1)
  await page.waitForTimeout(5000)
  await expect(page).toHaveURL(/\/home$/)
})
