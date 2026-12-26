// Sprint 11 Phase 1: every payment names its student and what it paid, from
// the server's resolved `targets`. An older API sends no `targets`.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, paymentShapes, pinSchoolDay } from '../../fixtures/finance'
import { useBsSchool } from '../../fixtures/bs-school'

const row = (page: Page, receipt: string) =>
  page.getByRole('row').filter({ hasText: receipt })

test.describe('Payment targets on the Payments list', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await pinSchoolDay(page, '2026-06-01')
  })

  test('names every student a payment was for; the card beside says what it paid', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.previousOnly, s.mixed, s.family, s.voided, s.refunded, s.plain] })
    await page.goto('/finance/payments?show=today')

    await expect(row(page, 'RCT-2082-0002')).toContainText('Sita Sharma')
    await expect(row(page, 'RCT-2082-0003')).toContainText('Aarav Sharma')
    await expect(row(page, 'RCT-2082-0004')).toContainText('Aarav Sharma, Sita Sharma')
    await expect(row(page, 'RCT-2082-0005')).toHaveCount(0)

    const card = page.locator('[data-record-id], [aria-label="Quick look"]').first()
    await row(page, 'RCT-2082-0001').click()
    await expect(card.getByRole('link', { name: 'INV-2082-0001' })).toHaveAttribute('href', /\/finance\/invoices\/inv-1$/)
    await row(page, 'RCT-2082-0002').click()
    await expect(card).toContainText('Previous balance')
    await row(page, 'RCT-2082-0004').click()
    await expect(card).toContainText('2 bills')
  })

  test('refunds and voids say what happened, and why', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.voided, s.refunded, s.plain] })
    await page.goto('/finance/payments?show=reversed')
    await expect(page.getByRole('row').filter({ hasText: 'Voided · Duplicate entry' })).toContainText('Sita Sharma')
    await expect(page.getByRole('row').filter({ hasText: 'Refunded · Overpaid' })).toContainText('Aarav Sharma')
  })

  test('search finds a payment by any student it paid for, whatever its day', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.previousOnly, s.family, s.plain] })
    await page.goto('/finance/payments')
    await page.getByRole('searchbox', { name: 'Search Payments' }).fill('Sita')
    await expect(row(page, 'RCT-2082-0002')).toBeVisible()
    await expect(row(page, 'RCT-2082-0004')).toBeVisible()
    await expect(row(page, 'RCT-2082-0001')).toHaveCount(0)
  })

  test('an older API without targets still names the student it knows', async ({ page }) => {
    const s = paymentShapes({ legacy: true })
    await mockFinanceApi(page, { payments: [s.previousOnly, s.family, s.plain] })
    await page.goto('/finance/payments?show=today')
    await expect(row(page, 'RCT-2082-0001')).toContainText('Aarav Sharma')
    await expect(row(page, 'RCT-2082-0004')).not.toContainText('Aarav Sharma, Sita Sharma')
  })
})

test.describe('Payment targets on the payment detail / receipt page', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  const paid = (page: Page) => page.getByRole('region', { name: 'What it paid' })

  test('a family receipt names each invoice and student', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.family] })
    await page.goto('/finance/payments/pay-family/receipt')
    await expect(paid(page).getByRole('link', { name: /INV-2082-0001.*Aarav Sharma/ })).toBeVisible()
    await expect(paid(page).getByRole('link', { name: /INV-2082-0002.*Sita Sharma/ })).toBeVisible()
  })

  test('a previous-balance receipt shows the as-of day and the student', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.previousOnly] })
    await page.goto('/finance/payments/pay-prev/receipt')
    await expect(paid(page).getByRole('link', { name: /Previous dues.*Sita Sharma · as of 1 Baishakh 2083/ })).toBeVisible()
  })

  test('a voided previous-balance payment still names its student', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.voided] })
    await page.goto('/finance/payments/pay-voided/receipt')
    await expect(page.getByText(/^Voided(: Duplicate entry)?\. It no longer counts\.$/)).toBeVisible()
    await expect(paid(page).getByRole('link', { name: /Previous dues.*Sita Sharma/ })).toBeVisible()
  })

  test('a refunded payment shows its invoice and student', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.refunded] })
    await page.goto('/finance/payments/pay-refunded/receipt')
    await expect(page.getByText(/^Refunded by cash on /)).toBeVisible()
    await expect(paid(page).getByRole('link', { name: /INV-2082-0001/ })).toHaveAttribute('href', /\/finance\/invoices\/inv-1$/)
    await expect(page.getByRole('region', { name: 'From' }).getByRole('link', { name: /Aarav Sharma/ })).toBeVisible()
  })
})

test.describe('Payment dates on a Bikram Sambat school', () => {
  test.use({ role: 'Accountant' })

  test('the receipt names a previous balance by the Bikram Sambat day', async ({ page }) => {
    test.setTimeout(60_000)
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.previousOnly] })
    await useBsSchool(page)
    await page.goto('/finance/payments/pay-prev/receipt')
    await expect(page.getByRole('region', { name: 'What it paid' }).getByRole('link', { name: /as of 1 Baishakh 2083/ })).toBeVisible()
  })
})
