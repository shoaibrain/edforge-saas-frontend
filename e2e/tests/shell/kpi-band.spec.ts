// spec: docs/responsiveness-sprint-plan.md (R3 — KPI band on phones)
// seed: e2e/tests/seed.spec.ts
// Remote routes — requires served remotes (see overview.spec.ts header).
//
// The shared StatBand: below 640px a 2-column grid (odd count → the lead
// tile spans the full width), labels readable rather than truncated, and no
// sideways scroll; at desktop widths one row of tiles.

import { test, expect } from '../../fixtures/test'
import type { Page } from '@playwright/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { mockFinanceApi } from '../../fixtures/finance'
import { mockPeopleApi } from '../../fixtures/people'
import { PHONE, expectNoHorizontalOverflow } from '../../fixtures/sheet'

async function bandTiles(page: Page) {
  const band = page.locator('[role="group"]:has(> [data-state])').first()
  await expect(band).toBeVisible()
  const tiles = band.locator('> [data-state]')
  await expect.poll(() => tiles.count()).toBeGreaterThan(1)
  return { band, tiles }
}

async function expectPhoneGrid(page: Page) {
  const { band, tiles } = await bandTiles(page)
  const n = await tiles.count()
  const bandBox = (await band.boundingBox())!
  const boxes = await Promise.all(
    Array.from({ length: n }, (_, i) => tiles.nth(i).boundingBox().then((b) => b!)),
  )
  // Odd count: the lead tile spans the band; the rest pair up.
  const pairStart = n % 2 === 1 ? 1 : 0
  if (pairStart === 1) expect(Math.abs(boxes[0].width - bandBox.width)).toBeLessThanOrEqual(2)
  const [a, b] = [boxes[pairStart], boxes[pairStart + 1]]
  expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1)
  expect(b.x).toBeGreaterThan(a.x)
  // Two columns — each paired tile is about half the band.
  expect(a.width).toBeLessThan(bandBox.width * 0.6)

  // Labels read in full: nothing cut sideways, and within the 2-line clamp.
  const clipped = await tiles.evaluateAll((els) =>
    els
      .map((el) => el.querySelector('span.uppercase') as HTMLElement | null)
      .filter((l): l is HTMLElement => !!l)
      .filter((l) => l.scrollWidth > l.clientWidth + 1 || l.scrollHeight > l.clientHeight + 1)
      .map((l) => l.textContent),
  )
  expect(clipped).toEqual([])
  await expectNoHorizontalOverflow(page)
}

async function expectDesktopRow(page: Page) {
  await page.setViewportSize({ width: 1280, height: 900 })
  const { tiles } = await bandTiles(page)
  const ys = await tiles.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().y)))
  expect(new Set(ys).size).toBe(1)
}

test.describe('KPI band — phone grid', () => {
  test.use({ viewport: PHONE })

  test('students @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page)
    await page.goto('/academics/students')
    await expectPhoneGrid(page)
    await expectDesktopRow(page)
  })

  test('staff @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockPeopleApi(page)
    await page.goto('/people/staff')
    await expectPhoneGrid(page)
    await expectDesktopRow(page)
  })
})

test.describe('KPI band — phone grid (finance)', () => {
  test.use({ viewport: PHONE, role: 'Accountant' })

  test('invoices (lead metric) @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page)
    await page.goto('/finance/invoices')
    await expectPhoneGrid(page)
    await expectDesktopRow(page)
  })
})
