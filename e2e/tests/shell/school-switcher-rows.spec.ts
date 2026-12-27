/**
 * The school switcher's rows grow with a name that wraps: in a list too long for the menu
 * they scroll, and none is squeezed into the next.
 */
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { E2E_TENANT } from '../../fixtures/roles'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

const NAMES = ['North Valley', 'South Valley', 'East Ridge', 'West Ridge', 'Lake View']

test('school names that wrap do not overlap the next row', async ({ page }) => {
  await freezeSchoolDay(page)
  await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
  await page.route('**/api/schools?**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        items: NAMES.map((place, i) => ({
          schoolId: i === 0 ? E2E_TENANT.schoolId : `long-name-${i}`,
          tenantId: E2E_TENANT.tenantId,
          name: `${place} Higher Secondary Boarding School and Residential Campus`,
          schoolCode: `E2E-0${i + 1}`,
          status: 'active',
        })),
        hasMore: false,
      }),
    }),
  )
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/home')
  await page.locator('button[data-school-head]').click()

  const rows = page.getByRole('menu').getByRole('menuitem')
  await expect(rows).toHaveCount(NAMES.length + 1)
  const spilling = await rows.evaluateAll((els) => els.filter((el) => el.scrollHeight > el.clientHeight).map((el) => el.textContent))
  expect(spilling).toEqual([])
})
