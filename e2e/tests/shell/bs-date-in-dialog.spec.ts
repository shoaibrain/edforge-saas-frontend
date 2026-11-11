// spec: docs/responsiveness-sprint-plan.md (P2b — dialogs on the shared Modal)
// seed: e2e/tests/seed.spec.ts
//
// The BS DateInput portals its calendar popup out of the DOM tree. Inside a
// shared @edforge/ui dialog that popup must still count as part of the
// dialog: picking a day must not be an "outside click" that closes the
// dialog, and Esc with the calendar open closes only the calendar.
// Driven through the real Create Academic Year modal (Settings → school →
// Academic Setup), on a Bikram Sambat school.

import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

test.describe('BS date picker inside a dialog', () => {
  test.use({ role: 'TenantAdmin' })

  test('picking a day keeps the dialog open; Esc closes only the calendar @smoke', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.route(`**/api/schools/${E2E_TENANT.schoolId}`, (route) =>
      route.fulfill({
        json: {
          schoolId: E2E_TENANT.schoolId,
          tenantId: E2E_TENANT.tenantId,
          name: E2E_TENANT.schoolName,
          schoolCode: 'E2E-01',
          schoolType: 'secondary',
          status: 'active',
          calendarSystem: 'bikram_sambat',
          enabledGradeLevels: ['1', '2'],
          address: {},
          contactInfo: {},
        },
      }),
    )
    await page.route('**/api/schools/*/academic-years**', (route) =>
      route.fulfill({ json: { items: [], hasMore: false } }),
    )

    await page.goto(`/settings/organization/schools/${E2E_TENANT.schoolId}?tab=academic-setup`)
    await page.getByRole('button', { name: /Create Academic Year/ }).first().click()

    const dialog = page.getByRole('dialog', { name: 'Create Academic Year' })
    await expect(dialog).toBeVisible()

    const startDate = dialog.getByRole('button', { name: /Select date \(BS\)/ }).first()
    await startDate.click()
    const calendar = page.getByRole('dialog', { name: /Bikram Sambat calendar/ })
    await expect(calendar).toBeVisible()
    await calendar.getByRole('button', { name: /^15 / }).first().click()

    // The day was picked and the dialog is still open.
    await expect(calendar).toHaveCount(0)
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: /Select date \(BS\)/ })).toHaveCount(1)

    // Esc with the calendar open closes only the calendar.
    await dialog.getByRole('button', { name: /Select date \(BS\)/ }).click()
    await expect(calendar).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(calendar).toHaveCount(0)
    await expect(dialog).toBeVisible()
  })
})
