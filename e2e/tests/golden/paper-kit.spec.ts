/**
 * Paper kit golden page (/dev/golden/paper, the approved Print ID cards view): the sheet turns to its
 * backs and mirrors, the pager walks the sheets, a phone shows three cards, and offline the one Print
 * button stays but says why it can't.
 */
import { test, expect } from '../../fixtures/test'

test.describe('paper kit golden', () => {
  test('desktop: the sheet, its backs and the pager', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/dev/golden/paper')
    await expect(page.getByText('18 cards on 2 sheets. 3 students have no photo yet.')).toBeVisible()
    await expect(page.getByRole('img', { name: /^Sheet 1, fronts: Lucas Hill, Violet Campbell/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Print 18 cards · 2 sheets' })).toBeVisible()

    await page.getByRole('radio', { name: 'Backs' }).click()
    await expect(page.getByRole('radio', { name: 'Backs' })).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByRole('img', { name: 'Sheet 1, backs, mirrored' })).toBeVisible()
    await expect(page.getByText(/^Backs run right to left/)).toBeVisible()

    await page.getByRole('button', { name: 'Next sheet' }).click()
    await expect(page.getByText('Sheet 2 of 2 · Logan to Felix')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next sheet' })).toHaveAttribute('aria-disabled', 'true')
    await page.getByRole('button', { name: 'Previous sheet' }).click()
    await expect(page.getByText('Sheet 1 of 2 · Lucas to James')).toBeVisible()
  })

  test('offline: Print stays and says why', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/dev/golden/paper?state=offline')
    const print = page.getByRole('button', { name: 'Print 18 cards · 2 sheets' })
    await expect(print).toHaveAttribute('aria-disabled', 'true')
    await expect(print).toHaveAccessibleDescription('Making the cards needs the internet.')
  })

  test('phone: three cards, then how many more @phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/dev/golden/paper')
    await expect(page.getByText('and 15 more, 2 sheets in all')).toBeVisible()
    await expect(page.getByRole('group', { name: /^Student identity card, / })).toHaveCount(3)
    await expect(page.getByRole('img', { name: /^Sheet 1/ })).toHaveCount(0)
  })
})
