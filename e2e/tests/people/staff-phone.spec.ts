// #717 B1 People on a phone. Runs in the phone projects (@phone). Remote route — requires served remotes.
// Written with the slice; GitHub Actions is refused for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Staff on a phone (P2)', () => {
  test('rows grouped by sign-in upright and by job on its side, a row pushes the person, no table or quick look @phone', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people/staff')
    await expect(page.getByRole('searchbox')).toBeVisible()
    if ((page.viewportSize()?.height ?? 0) > 500) {
      // Upright, board E2: who can't sign in comes first, with an Invite or Remind pill beside the row.
      const cant = page.getByRole('region', { name: 'Can’t sign in yet' })
      await expect(cant).toBeVisible()
      await expect(page.getByRole('region', { name: /^Signed in · / })).toBeVisible()
      await expect(cant.getByRole('button', { name: /^Invite / }).first()).toBeVisible()
      await expect(cant.getByRole('button', { name: /^Remind / }).first()).toBeVisible()
      await expectTapTargets(cant)
    } else {
      await expect(page.getByRole('region', { name: /^Teachers · / })).toBeVisible()
    }
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectFieldFontSize(page)
    const anita = page.getByRole('link', { name: /Anita Gurung/ })
    await expectTapTargets(anita)
    await anita.click()
    await expect(page).toHaveURL(/\/people\/staff\/staff-anita$/)
    await page.goto('/people/staff')
    await page.getByRole('button', { name: /Filters/ }).click()
    await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible()
  })
})
