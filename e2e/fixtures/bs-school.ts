import type { Page } from '@playwright/test'
import { E2E_TENANT } from './role-data.mjs'

/**
 * A Bikram Sambat school. The school's own calendarSystem wins over the
 * tenant's (useResolvedSettings), so both are set.
 */
export async function useBsSchool(page: Page) {
  await page.route('**/api/schools?**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            schoolId: E2E_TENANT.schoolId,
            tenantId: E2E_TENANT.tenantId,
            name: E2E_TENANT.schoolName,
            schoolCode: 'E2E-01',
            schoolType: 'secondary',
            status: 'active',
            calendarSystem: 'bikram_sambat',
            currentAcademicYearId: E2E_TENANT.academicYearId,
          },
        ],
        hasMore: false,
      }),
    }),
  )
  await page.route('**/api/tenants/my/settings**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        regional: {
          defaultCurrency: 'NPR',
          defaultTimezone: 'Asia/Kathmandu',
          defaultCalendarSystem: 'bikram_sambat',
          defaultDateFormat: 'YYYY-MM-DD',
          defaultNumberFormat: 'south_asian',
          defaultLocale: 'en-US',
          defaultWeekStartsOn: 'sunday',
        },
      }),
    }),
  )
}
