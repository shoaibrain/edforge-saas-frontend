import type { Page } from '@playwright/test'
import { SAMPLE } from '../../test-utils/fixtures/sample-school'
import { AUTH_STORAGE_KEY, E2E_TENANT } from './role-data.mjs'

const json = (body: unknown) => ({ contentType: 'application/json', body: JSON.stringify(body) })

/**
 * Switches on the pages behind a 'sample' flag, which the mocked build shows to the sample school's tenant only:
 * the signed-in person is given that tenant, with the E2E tenant's school and settings. Call it after the other
 * mocks (the last route registered answers) and before `goto`.
 */
export async function asSampleTenant(page: Page): Promise<void> {
  const id = SAMPLE.tenant.id
  await page.addInitScript(
    ([key, tenantId]) => {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (!saved?.state?.user) return
      saved.state.user.tenantId = tenantId
      localStorage.setItem(key, JSON.stringify(saved))
    },
    [AUTH_STORAGE_KEY, id] as const,
  )
  await page.route(`**/api/tenants/${id}`, (route) =>
    route.fulfill(json({ id, name: E2E_TENANT.tenantName, subdomain: E2E_TENANT.subdomain, archetype: E2E_TENANT.archetype, country: E2E_TENANT.country, tier: 'BASIC', createdAt: '2026-01-01T00:00:00.000Z', schools: [E2E_TENANT.schoolId], activeSchoolYear: E2E_TENANT.academicYearId })),
  )
  await page.route(`**/api/tenants/${id}/settings**`, (route) =>
    route.fulfill(
      json({
        onboardingCompletedAt: '2026-01-01T00:00:00.000Z',
        workspaceConfirmedAt: '2026-01-01T00:00:00.000Z',
        regional: { defaultCurrency: 'NPR', defaultTimezone: 'Asia/Kathmandu', defaultCalendarSystem: 'bikram_sambat', defaultLocale: 'ne-NP', defaultNumberFormat: 'south_asian', defaultWeekStartsOn: 'sunday' },
        lockHolders: [],
      }),
    ),
  )
}
