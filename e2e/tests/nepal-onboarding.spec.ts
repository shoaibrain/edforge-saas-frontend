/**
 * A new school in Nepal, from the first sign-in to its first pages.
 *
 * The account and its regional defaults are created by the operator before the
 * first sign-in (the backend's tenant seeder), so the journey starts there: the
 * API is mocked with the settings a Nepal tenant is seeded with.
 */

import { test, expect } from '../fixtures/test'
import { E2E_TENANT } from '../fixtures/role-data.mjs'
import { mockFinanceApi, payment, pinSchoolDay } from '../fixtures/finance'
import type { Page } from '@playwright/test'

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

/** A tenant nobody has set up yet. The wizard's own saves move it on. */
async function mockNewNepalSchool(page: Page) {
  const settings: Record<string, unknown> = {
    regional: {
      defaultCurrency: 'NPR',
      defaultTimezone: 'Asia/Kathmandu',
      defaultCalendarSystem: 'bikram_sambat',
      defaultLocale: 'ne-NP',
      defaultNumberFormat: 'south_asian',
      defaultWeekStartsOn: 'sunday',
    },
    lockHolders: [],
  }
  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}`, (r) =>
    r.fulfill(json({ id: E2E_TENANT.tenantId, name: 'Alder Ridge School', archetype: 'PABSON', country: 'NPL', tier: 'BASIC', schools: [] })))
  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}/settings**`, (r) => r.fulfill(json(settings)))
  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}/settings/confirm`, (r) => {
    settings.workspaceConfirmedAt = '2026-12-25T00:00:00.000Z'
    return r.fulfill(json({ confirmed: true, workspaceConfirmedAt: settings.workspaceConfirmedAt }))
  })
  await page.route(`**/api/tenants/${E2E_TENANT.tenantId}/onboarding/complete`, (r) => {
    settings.onboardingCompletedAt = '2026-12-25T00:00:00.000Z'
    return r.fulfill(json({ completed: true, onboardingCompletedAt: settings.onboardingCompletedAt }))
  })
  await page.route('**/api/schools', (r) => r.fulfill(json({ schoolId: 'school-new', id: 'school-new', name: 'Himalaya School' })))
  await page.route('**/api/schools/*/academic-years', (r) => r.fulfill(json({ yearId: 'year-new', id: 'year-new', name: '2083' })))
  await page.route('**/api/schools?**', (r) => r.fulfill(json({ items: [], hasMore: false })))
}

/** The school as the wizard creates it. The shared fixture's school says 'BS', which is not a value the API sends. */
async function mockNepalSchool(page: Page) {
  await page.route('**/api/schools?**', (r) => r.fulfill(json({
    items: [{
      schoolId: E2E_TENANT.schoolId, tenantId: E2E_TENANT.tenantId, name: E2E_TENANT.schoolName,
      schoolCode: 'E2E-01', schoolType: 'k12', status: 'active', calendarSystem: 'bikram_sambat',
      currentAcademicYearId: E2E_TENANT.academicYearId,
    }],
    hasMore: false,
  })))
}

async function toWorkspaceStep(page: Page) {
  await page.goto('/')
  await expect(page).toHaveURL(/\/onboarding$/)
  await page.getByRole('button', { name: 'Get Started' }).click()
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await expect(page.getByRole('heading', { name: 'Workspace Settings' })).toBeVisible()
}

test.describe('Nepal school onboarding', () => {
  test.use({ role: 'TenantAdmin' })

  test('the wizard shows Nepal settings and creates the school and year with them', async ({ page }) => {
    await mockNewNepalSchool(page)
    await toWorkspaceStep(page)

    await expect(page.getByText('Configured for Nepal')).toBeVisible()
    for (const value of ['NPR', 'Bikram Sambat', 'Asia/Kathmandu', 'South Asian (10,00,000)']) {
      await expect(page.getByText(value).first()).toBeVisible()
    }
    await page.getByRole('button', { name: 'Confirm & Continue' }).click()

    await expect(page.getByRole('heading', { name: 'Create Your First School' })).toBeVisible()
    await page.getByPlaceholder('e.g. Sunrise Academy').fill('Himalaya School')
    const school = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/api/schools'))
    await page.getByRole('button', { name: 'Create School' }).click()
    expect((await school).postDataJSON()).toMatchObject({
      name: 'Himalaya School',
      calendarSystem: 'bikram_sambat',
      timezone: 'Asia/Kathmandu',
      locale: 'ne-NP',
    })

    await expect(page.getByRole('heading', { name: 'Academic Year' })).toBeVisible()
    await page.getByLabel('Year Name').fill('2083')
    await page.getByLabel('Start Date').fill('2026-04-14')
    await page.getByLabel('End Date').fill('2027-04-13')
    const year = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/academic-years'))
    await page.getByRole('button', { name: 'Create Year' }).click()
    expect((await year).postDataJSON()).toMatchObject({ name: '2083', startDate: '2026-04-14', endDate: '2027-04-13' })

    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByRole('button', { name: 'Go to Dashboard' }).click()
    await expect(page).toHaveURL(/\/home$/)
  })

  test('the year step never offers a Bikram Sambat year as a calendar date', async ({ page }) => {
    await mockNewNepalSchool(page)
    await toWorkspaceStep(page)
    await page.getByRole('button', { name: 'Confirm & Continue' }).click()
    await page.getByPlaceholder('e.g. Sunrise Academy').fill('Himalaya School')
    await page.getByRole('button', { name: 'Create School' }).click()

    // A date field is Gregorian: a prefilled 2082-01-01 would be saved as the year 2082 AD.
    await expect(page.getByLabel('Start Date')).toHaveValue('')
    await expect(page.getByLabel('End Date')).toHaveValue('')
    await expect(page.getByRole('button', { name: 'Create Year' })).toBeDisabled()
  })

  for (const path of ['/home', '/academics']) {
    test(`${path} loads for a Nepal school without errors`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      // The local server has no Vercel analytics scripts; nothing else may 404.
      page.on('console', (m) => {
        if (m.type() === 'error' && !m.location().url.includes('/_vercel/')) errors.push(m.text())
      })
      await mockNepalSchool(page)
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      expect(errors).toEqual([])
    })
  }

  test('Finance shows Nepali rupees', async ({ page }) => {
    await pinSchoolDay(page)
    await mockFinanceApi(page)
    await mockNepalSchool(page)
    await page.goto('/finance')
    await expect(page.getByText(/NPR/).first()).toBeVisible()
  })

  test('a payment is dated in Bikram Sambat', async ({ page }) => {
    await pinSchoolDay(page)
    await mockFinanceApi(page, { payments: [payment({ paidAt: '2026-01-15T06:00:00.000Z', createdAt: '2026-01-15T06:00:00.000Z' })] })
    await mockNepalSchool(page)
    await page.goto('/finance/payments?month=all')
    await page.getByRole('cell', { name: /RCT-2082-0001/ }).last().click()
    // 15 January 2026 is 1 Magh 2082, 11:45 in Kathmandu.
    await expect(page.getByText(/Magh.*11:45/)).toBeVisible()
  })
})
