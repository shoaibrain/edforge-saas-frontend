/**
 * The smallest phone with the text at twice its usual size: on a parent's, a student's and a teacher's Today no
 * words run off the screen, spill out of their box, print over each other or are squeezed to a letter a line.
 */
import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'

/** Words that can't be read, leaving out what scrolls sideways or ends in an ellipsis on purpose. */
const unreadable = (page: Page) => page.locator('main').evaluate((main) => {
  const out: string[] = []
  for (const el of main.querySelectorAll<HTMLElement>('*')) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()) || el.closest('.sr-only')) continue
    const box = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    if (!box.width || style.textOverflow === 'ellipsis') continue
    let scrolls = false
    for (let p = el.parentElement; p && p !== main; p = p.parentElement) scrolls ||= getComputedStyle(p).overflowX === 'auto'
    if (scrolls) continue
    const size = parseFloat(style.fontSize)
    const text = el.textContent!.trim()
    const fault = box.right > window.innerWidth + 1 ? 'off the screen'
      : style.display !== 'inline' && el.scrollWidth > el.clientWidth + 1 ? 'spills'
        : parseFloat(style.lineHeight) < size ? 'lines overlap'
          : text.length > 6 && box.width < size * 3 ? 'squeezed'
            : null
    if (fault) out.push(`${fault}: ${text.slice(0, 40)}`)
  }
  return out
})

for (const [role, persona, content] of [['Parent', 'parent', 'Coming up'], ['Student', 'student', 'Your day'], ['Teacher', 'teacher', 'Your day']] as const) {
  test.describe(role, () => {
    test.use({ role })

    test('Today reads at 320 wide with the text at twice its size', async ({ page }) => {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Page.enable')
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } })
      await page.setViewportSize({ width: 320, height: 568 })
      await mockSampleSchool(page, { persona })
      await page.goto('/home')
      await expect(page.getByRole('heading', { level: 2, name: content })).toBeVisible()
      await page.waitForLoadState('networkidle')
      await expect.poll(() => unreadable(page)).toEqual([])
    })
  })
}
