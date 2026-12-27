// Task screens on a 320px phone: the name and the save button stay on screen.
import { test, expect } from '../../fixtures/test'
import { mockPeopleApi, PEOPLE_STAFF } from '../../fixtures/people'

test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true })

for (const font of [16, 32]) {
  test(`staff edit at ${font}px text: the name is whole and Save changes is on screen`, async ({ page }) => {
    await mockPeopleApi(page)
    if (font !== 16) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: font } })
    await page.goto(`/people/staff/${PEOPLE_STAFF[0].staffId}/edit`)

    const title = page.locator('[data-task-bar] h1')
    await expect(title).toHaveText('Edit Anita Gurung')
    expect(await title.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)

    const save = page.getByRole('button', { name: 'Save changes' })
    await expect(save).toBeInViewport({ ratio: 1 })
    expect(await save.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  })
}
