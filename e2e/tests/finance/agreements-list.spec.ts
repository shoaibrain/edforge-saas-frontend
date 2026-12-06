// Agreements list (FB-2.8, Wave 2 G1).
// Remote route — requires served remotes (PLAYWRIGHT_START_SERVER=1 → dev:mvp).
// Pins: every agreement is read through the wrapped { items, hasMore }
// envelope, the standing chips count them, and a chip filters in the page
// and writes the URL.

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi } from '../../fixtures/finance'

test.describe('Finance agreements list', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    // Dev-mode MF remotes compile on first hit — the earliest finance tests
    // on a fresh server can eat 30s+ of compile time before first paint.
    test.setTimeout(60_000)
    // Standing is relative to today: the mocked agreements run for the mocked
    // year (2025-04-14 → 2026-04-13), so today must fall inside it.
    await page.clock.setFixedTime(new Date('2026-01-15T06:00:00Z'))
    await mockFinanceApi(page)
  })

  test('counts the agreements by standing and lists those in force @smoke', async ({ page }) => {
    await page.goto('/finance/agreements')

    // In force by default: the active agreement shows, the draft waits under Drafts.
    await expect(page.getByText('Sharma Family Agreement 2082')).toBeVisible()
    const chips = page.getByRole('group', { name: 'Standing' })
    await expect(chips.getByRole('button', { name: /In force\s*1/ })).toBeVisible()
    await expect(chips.getByRole('button', { name: /Drafts\s*1/ })).toBeVisible()
    await expect(chips.getByRole('button', { name: /All\s*2/ })).toBeVisible()

    // The module did not fall into the finance error boundary.
    await expect(page.getByText(/Something went wrong|This page didn't open/)).toHaveCount(0)
  })

  test('the Drafts chip shows the draft and writes the URL', async ({ page }) => {
    await page.goto('/finance/agreements')
    await expect(page.getByText('Sharma Family Agreement 2082')).toBeVisible()

    await page.getByRole('group', { name: 'Standing' }).getByRole('button', { name: /Drafts/ }).click()
    await expect(page).toHaveURL(/chip=draft/)
    await expect(page.getByText('Thapa Brothers 2082')).toBeVisible()
    await expect(page.getByText('Sharma Family Agreement 2082')).toHaveCount(0)
  })
})
