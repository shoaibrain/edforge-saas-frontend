/** A school with more late accounts than one page: every one of them can be reached. */
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi } from '../../fixtures/finance'

const LATE = Array.from({ length: 120 }, (_, i) => ({
  id: `a${i}`, studentId: `stu-${i}`, schoolId: 's', studentName: `Student ${String(i + 1).padStart(3, '0')}`,
  balance: 1000, overdueAmount: 1000, daysLate: 200 - i, totalPaid: 0, lastPaymentDate: null, createdAt: '', updatedAt: '',
}))

test.use({ role: 'Accountant' })

test('the late list loads past the first hundred accounts', async ({ page }) => {
  await mockFinanceApi(page, {})
  // As the server does it: `late` is paged by cursor; a days-late order without it is one page and no more.
  await page.route('**/finance/schools/*/student-accounts?*', (route) => {
    const q = new URL(route.request().url()).searchParams
    const limit = Number(q.get('limit') ?? 50)
    const from = Number(q.get('cursor') ?? 0)
    const paged = q.get('late') === 'true'
    const hasMore = paged && from + limit < LATE.length
    return route.fulfill({ json: { items: LATE.slice(from, from + limit), hasMore, ...(hasMore ? { lastEvaluatedKey: String(from + limit) } : {}) } })
  })
  await page.goto('/finance/accounts?chip=late')

  // The table asks for the next page as its end comes into view.
  await expect(page.getByText('Student 001')).toBeVisible()
  await expect(async () => {
    await page.getByRole('row').last().scrollIntoViewIfNeeded()
    await expect(page.getByText('Student 120')).toBeAttached({ timeout: 500 })
  }).toPass()
})
