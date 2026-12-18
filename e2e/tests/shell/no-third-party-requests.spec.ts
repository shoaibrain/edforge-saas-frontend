// Privacy guard (shoaibrain/edforge#877): the shared fixture fails any test whose
// page requests a host outside the e2e allowlist. This spec walks the screens that
// used to call a remote avatar API with student and staff names and ids.
import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { mockFinanceApi } from '../../fixtures/finance'

const ROUTES = ['/finance/payments', '/finance/accounts', '/finance/invoices', '/academics/students', '/people/staff', '/settings']

test.describe('No third-party requests', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page)
    await mockFinanceApi(page)
  })

  for (const route of ROUTES) {
    test(`${route} requests only allowlisted hosts @smoke`, async ({ page }) => {
      await page.goto(route)
      await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
      await page.waitForLoadState('networkidle')
    })
  }
})
