// A Gregorian school's calendar counts in Gregorian months and writes no Bikram
// Sambat date (the page once drew every school in Bikram Sambat).
// seed: e2e/tests/seed.spec.ts

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const BS = /Baishakh|Jestha|Ashadh|Shrawan|Bhadra|Ashwin|Kartik|Mangsir|Poush|Magh\b|Falgun|Chaitra|208\d/

async function gregorianSchool(page: Page) {
  await page.route('**/api/schools?**', (route) =>
    route.fulfill({
      json: {
        items: [
          { schoolId: E2E_TENANT.schoolId, tenantId: E2E_TENANT.tenantId, name: E2E_TENANT.schoolName, schoolCode: 'E2E-01', schoolType: 'secondary', status: 'active', calendarSystem: 'gregorian', currentAcademicYearId: E2E_TENANT.academicYearId },
        ],
        hasMore: false,
      },
    }),
  )
  await page.route('**/api/tenants/my/settings**', (route) =>
    route.fulfill({
      json: {
        onboardingCompletedAt: '2026-01-01T00:00:00.000Z',
        workspaceConfirmedAt: '2026-01-01T00:00:00.000Z',
        regional: { defaultCurrency: 'USD', defaultTimezone: 'America/Chicago', defaultCalendarSystem: 'gregorian', defaultDateFormat: 'MM/DD/YYYY', defaultNumberFormat: 'international', defaultLocale: 'en-US', defaultWeekStartsOn: 'sunday' },
      },
    }),
  )
}

test.describe('calendar at a Gregorian school — principal', () => {
  test.use({ role: 'Principal' })

  for (const [width, height, views] of [
    [1440, 900, ['month', 'week', 'day', 'year', 'schedule']],
    [390, 844, ['month', 'week', 'day', 'schedule']],
  ] as const) {
    for (const view of views) {
      test(`${view} at ${width} px writes no Bikram Sambat date`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await freezeSchoolDay(page)
        await mockSchoolAtScale(page, 'Principal', { today: SCHOOL_DAY })
        await gregorianSchool(page)
        await page.goto(`/calendar?view=${view}`)
        const shown = page.locator(`[data-calendar-view="${view}"]`)
        await expect(shown).toBeVisible()
        await expect(shown).not.toContainText('Loading')
        await expect(page.locator('body')).toContainText(String(Number(SCHOOL_DAY.slice(0, 4))))
        expect(await page.locator('body').innerText()).not.toMatch(BS)
        if (process.env.CAPTURE) await page.screenshot({ path: `${process.env.CAPTURE}/${view}-${width}.png` })
      })
    }
  }
})
