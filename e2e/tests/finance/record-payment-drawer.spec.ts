// Record-payment drawer (FIN-3.5). Pins the F-11 scenario seen live: the first
// submit commits on the server but its answer is lost. The drawer must not
// let a changed request silently record a second payment, and the figures it
// shows must be the server's, not ones worked out from the form.

import type { Page, Route } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi, payment } from '../../fixtures/finance'

type Dict = Record<string, unknown>

/** A server that commits payments, so the invoice and its payments read back as the books stand. */
async function mockBooks(page: Page, opts: { due: number; loseFirstAnswer: 'after_commit' | 'before_commit' }) {
  const books = { due: opts.due, payments: [] as Dict[] }
  const posts: Array<{ amount: number; idempotencyKey: string }> = []
  const byKey = new Map<string, Dict>()

  await mockFinanceApi(page, { invoices: [invoice({ id: 'inv-1', amountDue: opts.due })] })
  await page.route('**/api/finance/schools/*/invoices/inv-1', (route: Route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(invoice({ id: 'inv-1', amountDue: books.due })) }),
  )
  await page.route('**/api/finance/schools/*/invoices/inv-1/payments', (route: Route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(books.payments) }),
  )
  await page.route('**/api/finance/schools/*/payments/manual', async (route: Route) => {
    const body = route.request().postDataJSON() as { amount: number; idempotencyKey: string }
    posts.push({ amount: body.amount, idempotencyKey: body.idempotencyKey })
    const commit = () => {
      const replay = byKey.get(body.idempotencyKey)
      if (replay) return replay
      const paid = payment({
        id: `pay-${books.payments.length + 1}`,
        receiptNumber: `RCT-2082-004${books.payments.length + 1}`,
        amount: body.amount,
        gateway: 'cash',
        status: 'completed',
        invoiceId: 'inv-1',
      })
      books.payments.push(paid)
      books.due -= body.amount
      byKey.set(body.idempotencyKey, paid)
      return paid
    }
    if (posts.length === 1) {
      if (opts.loseFirstAnswer === 'after_commit') commit()
      return route.abort('timedout')
    }
    return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(commit()) })
  })
  return { books, posts }
}

test.describe('Record-payment drawer (Accountant)', () => {
  test.use({ role: 'Accountant' })

  test('an answer lost after the server committed: shown as recorded, with the books’ remaining due @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    const { posts } = await mockBooks(page, { due: 2000, loseFirstAnswer: 'after_commit' })

    await page.goto('/finance/invoices/inv-1')
    await page.getByRole('button', { name: 'Record Payment' }).first().click()
    await page.getByLabel('Amount received').fill('1000')
    await page.getByRole('button', { name: /^Record .*1,000/ }).click()

    const drawer = page.getByRole('dialog', { name: 'Record Payment' })
    await expect(drawer.getByText('RCT-2082-0041', { exact: true })).toBeVisible()
    await expect(drawer.getByText(/NPR 1,000\.00 remains due/)).toBeVisible()
    expect(posts).toHaveLength(1)
  })

  test('an answer lost before the server committed: the form locks, and only the same request goes again', async ({ page }) => {
    test.setTimeout(60_000)
    const { posts } = await mockBooks(page, { due: 2000, loseFirstAnswer: 'before_commit' })

    await page.goto('/finance/invoices/inv-1')
    await page.getByRole('button', { name: 'Record Payment' }).first().click()
    const amount = page.getByLabel('Amount received')
    await amount.fill('1000')
    await page.getByRole('button', { name: /^Record .*1,000/ }).click()

    const drawer = page.getByRole('dialog', { name: 'Record Payment' })
    await expect(drawer.getByText(/may have been recorded/)).toBeVisible()
    await expect(drawer.getByText(/isn't on this invoice yet/)).toBeVisible()
    await expect(amount).toBeDisabled()

    await drawer.getByRole('button', { name: /^Record .*1,000.* again/ }).click()
    await expect(drawer.getByText('RCT-2082-0041', { exact: true })).toBeVisible()
    await expect(drawer.getByText(/NPR 1,000\.00 remains due/)).toBeVisible()
    expect(posts.map((p) => p.amount)).toEqual([1000, 1000])
    expect(posts[1].idempotencyKey).toBe(posts[0].idempotencyKey)
  })
})
