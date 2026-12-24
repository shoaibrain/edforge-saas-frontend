/**
 * Two pieces of the design 2.0.2 frame, the same steps on the build and, with DESIGN_PROTOTYPE_URL, on the prototype:
 * - Phone list bar: once the list scrolls, the bar's small title carries the list's line ("48 staff", 15/18 over
 *   12/15), and pressing it opens the Show sheet (kit `.pbar.pl-sub`).
 * - Trails on desktop: a class reads "Classes › Grade 9 A" (no module crumb); a driver's Drive page has none.
 */
import type { Page } from '@playwright/test'
import { expect, test } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'

const PROTOTYPE = process.env.DESIGN_PROTOTYPE_URL
const GRADE_9A = 'da9be554-e3d7-57dd-8c40-08c13e5b078d'

/** Scrolls the list's own scroller (or the page) far enough for the line to go under the bar. */
async function scrollList(page: Page) {
  await page.evaluate(() => {
    const el = [...document.querySelectorAll<HTMLElement>('*')].find((e) => {
      const o = getComputedStyle(e).overflowY
      return (o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 200
    })
    if (el) {
      el.scrollTop = 900
      el.dispatchEvent(new Event('scroll'))
    } else window.scrollTo(0, 900)
  })
}

const lineOf = (page: Page, title: string) =>
  page.evaluate((sel) => {
    const t = document.querySelector(sel)
    return t ? [...t.querySelectorAll('span')].map((s) => { const c = getComputedStyle(s); return [s.textContent, c.fontSize, c.lineHeight, c.fontWeight] }) : null
  }, title)

const STAFF_LINE = [
  ['Staff', '15px', '18px', '600'],
  ['48 staff', '12px', '15px', '500'],
]

test.describe('phone list bar', () => {
  test.use({ role: 'TenantAdmin', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('build', async ({ page }) => {
    await mockSampleSchool(page, { persona: 'admin' })
    await page.goto('/people/staff')
    await expect(page.getByText('Claire Greene').first()).toBeVisible({ timeout: 30_000 })
    await scrollList(page)
    await expect(page.locator('[data-top-bar]')).toHaveAttribute('data-titled', 'true')
    expect(await lineOf(page, '[data-top-bar] [data-bar-title]')).toEqual(STAFF_LINE)
    await page.locator('[data-top-bar] button[data-bar-title]').click()
    await expect(page.getByRole('dialog', { name: 'Show' })).toBeVisible()
  })

  test('prototype', async ({ browser }) => {
    test.skip(!PROTOTYPE, 'DESIGN_PROTOTYPE_URL is not set')
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    await page.goto(`${PROTOTYPE}/screens/people/staff/staff.html?device=phone&theme=light&persona=admin&state=default`)
    await expect(page.locator('.pl-line')).toBeVisible()
    await scrollList(page)
    await expect(page.locator('.pbar.pl-sub.glassy')).toBeVisible()
    expect(await lineOf(page, '.pbar .inl')).toEqual(STAFF_LINE)
    await page.locator('.pbar .inl').click()
    await expect(page.getByRole('dialog', { name: 'Show' })).toBeVisible()
    await page.close()
  })
})

const crumbsOf = (page: Page, sel: string) =>
  page.evaluate((s) => [...document.querySelectorAll(s)].map((n) => (n.textContent ?? '').replace(/\s+/g, '')), sel)

test.describe('trails on desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  for (const [persona, role] of [['admin', 'TenantAdmin'], ['teacher', 'Teacher']] as const) {
    test.describe(`a class, as ${persona}`, () => {
      test.use({ role })
      test('build', async ({ page }) => {
        await mockSampleSchool(page, { persona })
        await page.goto(`/academics/classrooms/${GRADE_9A}`)
        const trail = page.getByRole('navigation', { name: 'Breadcrumb navigation' })
        await expect(trail).toContainText('Grade 9 A', { timeout: 30_000 })
        expect(await trail.locator('li').allTextContents()).toEqual(['Classes', 'Grade 9 A'])
      })
      test('prototype', async ({ browser }) => {
        test.skip(!PROTOTYPE, 'DESIGN_PROTOTYPE_URL is not set')
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
        await page.goto(`${PROTOTYPE}/screens/academics/classes/classroom-stream.html?device=desktop&theme=light&persona=${persona}&state=default`)
        await expect(page.locator('nav.crumb')).toBeVisible()
        expect(await crumbsOf(page, 'nav.crumb')).toEqual(['Classes›Grade8B'])
        await page.close()
      })
    })
  }

  test.describe("a driver's Drive page", () => {
    test.use({ role: 'Staff' })
    test('build', async ({ page }) => {
      await mockSampleSchool(page, { persona: 'driver' })
      await page.goto('/people/transport/drive')
      await expect(page.locator('[data-top-bar], header').first()).toBeVisible({ timeout: 30_000 })
      await expect(page.getByRole('navigation', { name: 'Breadcrumb navigation' })).toHaveCount(0)
    })
    test('prototype', async ({ browser }) => {
      test.skip(!PROTOTYPE, 'DESIGN_PROTOTYPE_URL is not set')
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
      await page.goto(`${PROTOTYPE}/screens/people/transport/driver-trip.html?device=desktop&theme=light&persona=driver&state=default`)
      await expect(page.locator('.topbar')).toBeVisible()
      await expect(page.locator('nav.crumb')).toHaveCount(0)
      await page.close()
    })
  })
})
