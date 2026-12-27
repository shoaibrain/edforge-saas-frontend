/**
 * A parent's and a student's Today draw on the large-school sample: the mock must answer a child's own reads in
 * the backend's shapes, or the page fails to open.
 */
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay, settle } from '../../fixtures/core-routes'

for (const role of ['Parent', 'Student'] as const) {
  test.describe(role, () => {
    test.use({ role })

    for (const size of ['parity', 'large'] as const) {
      test(`Today opens (${size})`, async ({ page }) => {
        const crashes: string[] = []
        page.on('pageerror', (e) => crashes.push(e.message))
        page.on('console', (m) => { if (m.text().includes('route error')) crashes.push(m.text()) })
        await freezeSchoolDay(page)
        await mockSchoolAtScale(page, role, { today: SCHOOL_DAY, size })
        const childRead = page.waitForResponse(/\/api\/academics\/students\/[^/]+\/sections/)
        await page.goto('/home')
        await childRead
        await settle(page)
        // The crash comes a render after the read answers, so let the page's reads finish first.
        await page.waitForLoadState('networkidle')
        await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
        await expect(page.getByText("This page couldn't open")).toHaveCount(0)
        expect(crashes).toEqual([])
      })
    }
  })
}
