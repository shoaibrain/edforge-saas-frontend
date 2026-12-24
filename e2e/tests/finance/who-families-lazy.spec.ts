// The Who field on Record a payment and Bill students reads the school's
// families the first time someone uses it, never with the page.

import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

const isFamiliesList = (url: string) => /\/academics\/schools\/[^/]+\/families$/.test(new URL(url).pathname)

for (const route of ['/finance/payments/record', '/finance/invoices/generate']) {
  test(`${route} reads the families when the Who field is used, not on open @smoke`, async ({ page }) => {
    test.setTimeout(60_000)
    await freezeSchoolDay(page)
    await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
    const reads: string[] = []
    page.on('request', (req) => {
      if (isFamiliesList(req.url())) reads.push(req.url())
    })
    await page.goto(route)
    const who = page.getByRole('combobox').first()
    await expect(who).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(reads, 'families read with the page').toEqual([])

    await who.click()
    await who.fill('family')
    await expect(page.getByRole('option', { name: /^Family / }).first()).toBeVisible()
    expect(reads.length).toBeGreaterThan(0)
  })
}
