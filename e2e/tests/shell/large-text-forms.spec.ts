// At twice the text size on a phone, form fields stay inside the screen.
import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

for (const [name, path] of [
  ['add classroom', '/academics/classrooms/create'],
  ['add course', '/academics/curriculum/create'],
] as const) {
  test(`${name}: every field ends on screen at 200% text`, async ({ page }) => {
    await mockAcademicsApi(page)
    const session = await page.context().newCDPSession(page)
    await session.send('Page.enable')
    await session.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } })
    await page.goto(path)
    const fields = page.locator('main input:visible')
    await expect(fields.first()).toBeVisible()
    const right = await fields.evaluateAll((els) => Math.max(...els.map((el) => el.getBoundingClientRect().right)))
    expect(right).toBeLessThanOrEqual(390)
  })
}
