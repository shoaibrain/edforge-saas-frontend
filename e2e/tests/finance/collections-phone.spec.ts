// Collections on a phone with a school's real-sized money: many millions, ten
// months all still out, long class and way-to-pay names. Nothing may be cut off.

import { test, expect } from '../../fixtures/test'
import { dashboardSummary, mockFinanceApi, pinSchoolDay } from '../../fixtures/finance'
import { expectNoHorizontalOverflow } from '../../fixtures/hig'

const MONTHS = Array.from({ length: 10 }, (_, i) => {
  const month = `2026-${String(i + 1).padStart(2, '0')}`
  return { month, startDate: `${month}-01`, billed: 123456789, paidOnBills: 0 }
})

const dashboard = dashboardSummary({
  totalInvoiced: 1234567890,
  totalCollected: 0,
  outstanding: 1234567890,
  months: MONTHS,
  stillOutByMonth: MONTHS.map((m) => ({ month: m.month, bills: 1250, daysLate: 300 })),
  paymentsByGatewayAmount: { bank_transfer: 98765432100, cash: 12345678900, cheque: 7654321000, online: 4567890120 },
  byGradeLevel: [{ gradeLevel: '9', invoiceCount: 6, totalInvoiced: 1234567890, totalCollected: 0, outstanding: 1234567890 }],
})

test.describe('Collections on a phone', () => {
  test.use({ role: 'Accountant' })

  for (const width of [320, 360, 390]) {
    test(`shows long amounts in full at ${width} wide @phone`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 })
      await pinSchoolDay(page)
      await mockFinanceApi(page, { dashboard })
      await page.goto('/finance/reports/collections')
      await expect(page.getByRole('heading', { name: 'How it came in' })).toBeVisible()

      await expectNoHorizontalOverflow(page)
      // Nothing inside the report reaches past the screen, or past the box that holds it.
      const cut = await page.locator('[data-page="collections"], #main-content').last().evaluate((root, screen) =>
        [...root.querySelectorAll('section, section p, section li, section span, h3')]
          .filter((el) => el.getClientRects().length > 0 && !el.closest('[data-scrolls]'))
          .filter((el) => el.getBoundingClientRect().right > screen + 0.5 || (el.matches('li, span') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline'))
          .map((el) => `${el.tagName} ${el.textContent?.trim().slice(0, 40)}`), width)
      expect(cut).toEqual([])
    })
  }
})
