// #717 B1 People on a phone. Runs in the phone projects (@phone). Remote route — requires served remotes.
// Written with the slice; GitHub Actions is refused for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Staff on a phone (P3)', () => {
  test('rows show name, job and today, a row pushes the person, no table @phone', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people/staff')
    // A phone's one search is the dock's (DK-16, #1558).
    await expect(page.locator('[data-dock] [data-dock-search]')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Who is on now' })).toHaveCount(0)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectFieldFontSize(page)
    const anita = page.getByRole('list', { name: 'Staff' }).getByRole('listitem').filter({ hasText: 'Anita Gurung' }).first()
    await expect(anita.getByText('On now')).toBeVisible()
    await expectTapTargets(anita)
    await anita.click()
    await expect(page).toHaveURL(/\/people\/staff\/staff-anita$/)
  })
})
