import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'

for (const [name, opener] of [['account', '[data-dock-me]'], ['search', '[data-dock-search]']] as const) {
  test(`the dock leaves while ${name} is open and focus comes back @phone`, async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/home')
    const button = page.locator(`${opener} button, button${opener}`).first()
    const dock = page.locator('[data-dock]')
    await button.click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(dock).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(dock).toBeVisible()
    await expect(button).toBeFocused()
  })
}

// A search of the list in place is not a dialog: rows keep passing under the edge.
test('the scroll edge stays while a list is searched in place @phone', async ({ page }) => {
  await mockPeopleApi(page)
  await page.goto('/people/staff')
  await page.locator('[data-dock-find]').click()
  await expect(page.locator('[data-dock-field]')).toBeVisible()
  await expect(page.locator('[data-dock-edge]')).toHaveCSS('visibility', 'visible')
})
