/**
 * A parent can read every amount on the fees page and on a bill, on a small phone with the text at twice its
 * usual size: no figure runs past the screen or past the edge of the box it sits in.
 */
import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

const line = (id: string, description: string, amount: number, quantity: number, discount: number, taxAmount: number) =>
  ({ id, feeStructureId: 'fee-1', description, amount, quantity, discount, taxRate: 13, taxAmount, total: amount * quantity - discount + taxAmount, feeType: 'tuition' })

/** A bill with long rupee figures, a discount and tax: the widest a line gets. */
const bill = (studentId: string) => ({
  id: 'inv-large-text', invoiceNumber: 'INV-2082-000412', studentAccountId: 'acc-1', studentId, studentName: 'Aarav Bista', schoolId: 'school-e2e', schoolName: 'EdForge E2E Secondary School',
  academicYear: '2082-2083', billingPeriod: 'Mangsir 2083', gradeLevel: '4',
  lineItems: [line('l1', 'Transportation and boarding charges', 125000, 2, 25000, 29250), line('l2', 'Tuition', 98500, 1, 0, 0)],
  subtotal: 348500, taxTotal: 29250, discountTotal: 25000, grandTotal: 352750, amountPaid: 125000, amountDue: 227750, currency: 'NPR',
  dueDate: '2026-12-01', issuedDate: '2026-11-15', status: 'overdue', createdAt: '2026-11-15T00:00:00Z', updatedAt: '2026-11-15T00:00:00Z',
})

/** Every text that names an amount and can't be read whole. */
const cutAmounts = (page: Page) => page.locator('main').evaluate((main) => {
  const out: string[] = []
  for (const el of main.querySelectorAll<HTMLElement>('*')) {
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim()
    if (!/NPR|\d,\d{3}/.test(text)) continue
    const box = el.getBoundingClientRect()
    if (!box.width) continue
    let edge = window.innerWidth
    for (let p = el.parentElement; p && p !== main; p = p.parentElement) {
      if (getComputedStyle(p).overflowX !== 'visible') edge = Math.min(edge, p.getBoundingClientRect().right)
    }
    const spills = getComputedStyle(el).display !== 'inline' && el.scrollWidth > el.clientWidth + 1
    if (box.right > edge + 1 || spills) out.push(text.slice(0, 60))
  }
  return out
})

test.describe('Parent', () => {
  test.use({ role: 'Parent' })

  for (const width of [320, 430]) {
    test(`every amount reads at ${width} wide with the text at twice its size`, async ({ page }) => {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Page.enable')
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } })
      await page.setViewportSize({ width, height: 900 })
      await freezeSchoolDay(page)
      await mockSchoolAtScale(page, 'Parent', { today: SCHOOL_DAY })
      await page.route((url) => /\/api\/finance\/schools\/[^/]+\/invoices$/.test(url.pathname), (route) =>
        route.fulfill({ json: { items: [bill(new URL(route.request().url()).searchParams.get('studentId') ?? '')], hasMore: false } }))

      await page.goto('/parent-portal/fees')
      const row = page.getByRole('button', { name: /INV-2082-000412/ })
      await expect(row).toBeVisible({ timeout: 30_000 })
      await expect.poll(() => cutAmounts(page)).toEqual([])

      await row.click()
      await expect(page.getByRole('heading', { name: /INV-2082-000412/ })).toBeVisible()
      await expect.poll(() => cutAmounts(page)).toEqual([])
    })
  }
})
