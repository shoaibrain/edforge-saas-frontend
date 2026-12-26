/**
 * Printing a page of the app prints all of it: the app scrolls inside <main>,
 * so without the shared print rule paper holds only the first screen.
 */
import { expect, test } from '../../fixtures/test'
import { invoice, mockFinanceApi } from '../../fixtures/finance'

const LINES = Array.from({ length: 30 }, (_, i) => ({
  id: `line-${i}`,
  feeStructureId: 'fee-tuition',
  description: `Fee line ${i + 1}`,
  amount: 1000,
  quantity: 1,
  discount: 100,
  taxRate: 1,
  taxAmount: 9,
  total: 909,
}))

/** A4 pages the browser would print. */
const pagesOf = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 0

test.describe('printing an app page', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  test.skip(({ browserName }) => browserName !== 'chromium', 'page.pdf is Chromium only')

  test('an invoice prints every line and column, without the app chrome', async ({ page }) => {
    await mockFinanceApi(page, { invoices: [invoice({ lineItems: LINES })] })
    await page.goto('/finance/invoices/inv-1')
    await expect(page.getByText('Fee line 30, NPR 100 off, with NPR 9 tax', { exact: true })).toBeVisible()

    expect(pagesOf(await page.pdf({ format: 'A4' }))).toBeGreaterThan(1)

    // Paper is as narrow as a phone, so the app lays itself out as one.
    await page.setViewportSize({ width: 680, height: 1009 })
    await expect(page.locator('.ef-dock')).toBeVisible()
    await page.emulateMedia({ media: 'print' })

    const cut = await page.evaluate(() => {
      const main = document.querySelector('main')!
      return main.scrollHeight - main.clientHeight
    })
    expect(cut).toBeLessThanOrEqual(1)
    await expect(page.locator('.ef-dock')).toBeHidden()
    await expect(page.locator('.ef-bar')).toBeHidden()
    // The invoice paper says each line's discount and tax beside it, with its total.
    await expect(page.getByText('Fee line 30, NPR 100 off, with NPR 9 tax', { exact: true })).toBeVisible()
    await expect(page.getByText('909', { exact: true }).last()).toBeVisible()
  })
})
