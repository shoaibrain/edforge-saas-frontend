// Showing, then "Add to your calendar app" (shell/calendar/month, the `subscribe` states).
// seed: e2e/tests/seed.spec.ts

import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow } from '../../fixtures/hig'

const YEAR = { schoolWeek: [0, 1, 2, 3, 4, 5], startDate: '2026-04-14', endDate: '2027-04-13', days: [], months: [], blocks: [], terms: [], exams: [], fees: [] }

test.describe('calendar in another app — parent', () => {
  test.use({ role: 'Parent' })

  for (const [name, width, height] of [
    ['desktop', 1440, 900],
    ['ipad', 820, 1180],
    ['phone', 390, 844],
  ] as const) {
    test(`Showing makes a link at ${name} width`, async ({ page }) => {
      const picture = async (state: string) => {
        if (!process.env.CAPTURE) return
        await page.waitForTimeout(600)
        await page.screenshot({ path: `${process.env.CAPTURE}/${state}-${name}.png` })
      }
      await page.setViewportSize({ width, height })
      await page.route('**/api/academics/attendance/school-calendar**', (route) => route.fulfill({ json: YEAR }))
      await page.route('**/api/finance/schools/*/invoices**', (route) => route.fulfill({ json: { items: [] } }))
      await page.route('**/api/calendar-feeds**', (route) =>
        route.request().method() === 'POST' ? route.fulfill({ json: { feedUrl: `/calendar-feeds/${'q'.repeat(43)}.ics`, token: 'q'.repeat(43) } }) : route.fulfill({ json: { items: [] } }),
      )
      await page.goto('/calendar')
      await page.getByRole('button', { name: /^Showing/ }).click()
      const add = page.getByRole('menuitem', { name: 'Add to your calendar app' })
      await expect(add).toBeVisible()
      await picture('showing')
      await add.click()
      const make = page.getByRole('button', { name: 'Make your link' })
      await expect(make).toBeVisible()
      await picture('subscribe')
      await make.click()
      await expect(page.getByLabel('Link', { exact: true })).toHaveValue(/\.ics$/)
      await expect(page.getByRole('link', { name: 'Open in calendar app' })).toBeVisible()
      await picture('subscribe-link')
      await expectNoHorizontalOverflow(page)
    })
  }
})
