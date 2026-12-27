// On a phone a credit note opens as a sheet; what it asks next has to come up over that sheet.
import { test, expect } from '../../fixtures/test'

test.use({ role: 'TenantAdmin', viewport: { width: 390, height: 844 }, hasTouch: true })

const note = {
  id: 'cn-1', studentAccountId: 'acc-1', studentId: 'st-1', schoolId: 's', amount: 500, remainingAmount: 500,
  currency: 'NPR', type: 'scholarship', description: 'Merit award', status: 'active', effectiveDate: '2026-01-01',
  appliedTo: [], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', version: 1,
}

test('cancelling a credit note can be answered', async ({ page }) => {
  await page.route('**/finance/schools/*/credit-notes**', (route) => route.fulfill({ json: { items: [note], hasMore: false } }))
  await page.goto('/finance/credit-notes?sel=cn-1')
  await page.getByRole('button', { name: 'Cancel credit note' }).click()
  const ask = page.getByRole('dialog', { name: 'Cancel this credit note?' })
  await ask.getByRole('button', { name: /keep/i }).click()
  await expect(ask).toBeHidden()
})
