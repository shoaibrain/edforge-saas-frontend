/** An admin opens on 60+ days late; when no account is that late the page shows who owes instead. */
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi } from '../../fixtures/finance'

const NAMES = ['Ansel Reed', 'Bina Cole', 'Caleb Frost', 'Dana Ortiz', 'Eli Marsh', 'Farah Quinn', 'Gabe Lund', 'Hana Pierce', 'Ivo Baines']
const OWING = Array.from({ length: 25 }, (_, i) => ({
  id: `a${i}`, studentId: `stu-${i}`, schoolId: 's', studentName: i < NAMES.length ? NAMES[i] : `Student ${i + 1}`, gradeLevel: String((i % 8) + 1),
  balance: 1800 - i * 40, overdueAmount: i < 7 ? 1800 - i * 40 : 0, daysLate: i < 7 ? 20 : 0, totalPaid: 0, lastPaymentDate: null, createdAt: '', updatedAt: '',
}))

test.use({ role: 'TenantAdmin' })

test('an empty 60+ preset opens on who owes', async ({ page }) => {
  await mockFinanceApi(page, {})
  await page.route('**/finance/schools/*/student-accounts?*', (route) => {
    const late = new URL(route.request().url()).searchParams.get('late') === 'true'
    return route.fulfill({ json: { items: late ? OWING.slice(0, 7) : OWING, hasMore: false } })
  })
  await page.route('**/finance/schools/*/student-accounts/summary*', (route) =>
    route.fulfill({ json: { totalAccounts: 40, accountsWithBalance: 25, accountsFullyPaid: 15, totalOutstanding: 33000, totalPaid: 0, truncated: false } }),
  )
  await page.goto('/finance/accounts')

  await expect(page.getByText('Nobody is 60+ days late. Showing everyone who owes.')).toBeVisible()
  await expect(page.getByText('Ansel Reed').first()).toBeVisible()
  await expect(page).toHaveURL(/chip=all/)
})
