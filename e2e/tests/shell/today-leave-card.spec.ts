// The staff leave card on a leader's Today reads at 1024 px: an iPad on its side, and a computer's
// window that wide, where the menu beside the page leaves the day the least room.

import { test, expect } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'

for (const [name, touch] of [['an iPad on its side', true], ['a computer', false]] as const) {
  test.describe(`Today at 1024 on ${name}`, () => {
    test.use({ role: 'PrincipalTeacher', viewport: { width: 1024, height: 768 }, hasTouch: touch, isMobile: touch })

    test('the staff leave card has room for its words and its button', async ({ page }, info) => {
      await mockSampleSchool(page, { persona: 'principal' })
      await page.goto('/home')
      const day = page.getByRole('region', { name: 'The school day, period by period' })
      const title = day.getByText(/^Decide \d+ staff leave requests? before staff go home$/)
      const button = day.getByRole('link', { name: /^Review \d+ leave requests?$/ })
      await expect(button).toBeVisible()
      await page.waitForLoadState('networkidle')
      await button.scrollIntoViewIfNeeded()
      await page.screenshot({ path: info.outputPath('leave-card-1024.png') })

      const lines = await title.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)))
      expect(lines, 'lines the title takes').toBeLessThanOrEqual(2)
      const [words, pill, column] = await Promise.all([title.boundingBox(), button.boundingBox(), day.boundingBox()])
      expect(pill!.x, 'the button starts with the words or after them').toBeGreaterThanOrEqual(words!.x - 1)
      expect(pill!.x + pill!.width, 'the button stays in the day').toBeLessThanOrEqual(column!.x + column!.width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    })
  })
}
