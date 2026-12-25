// With no photo, a person is shown by their initials, never a drawn face
// (design I-7, #1470). Each test checks the initials on a surface that names the
// person, and that no generated /avatar/ picture is drawn there.
import type { Locator, Page, Route } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, payment, SCHOOL_ID } from '../../fixtures/finance'
import { mockPeopleApi, PEOPLE_LEAVE, staff } from '../../fixtures/people'
import { mockAcademicsApi, ACADEMICS_ROSTER, ACADEMICS_SECTION_ID } from '../../fixtures/academics'

const STU_A = 'a1a1a1a1-0000-4000-8000-000000000001'
const STU_B = 'b2b2b2b2-0000-4000-8000-000000000002'
const STAFF_A = 'c3c3c3c3-0000-4000-8000-000000000003'
const STAFF_B = 'd4d4d4d4-0000-4000-8000-000000000004'

function json(body: unknown) {
  return { status: 200, contentType: 'application/json', body: JSON.stringify(body) }
}

/**
 * The person's circle: named for them, or a silent one when their name is
 * written beside it (Avatar `decorative`), a few levels up.
 */
const circleOf = (scope: Page | Locator, name: string) => {
  const initials = name.split(' ').map((word) => word[0]).join('')
  return scope
    .locator(`xpath=//*[@data-avatar="initials"][*[@data-initials="${initials}"]][@aria-label="${name}" or (@aria-hidden="true" and ancestor::*[position() <= 4][contains(normalize-space(.), "${name}") or contains(@aria-label, "${name}") or @title="${name}"])]`)
    .first()
}

const expectInitialsOf = (scope: Page | Locator, name: string) => expect(circleOf(scope, name)).toBeVisible()

const expectNoDrawnFace = (page: Page) => expect(page.locator('img[src^="/avatar/"]')).toHaveCount(0)

test.describe('Avatars: finance (Accountant)', () => {
  test.use({ role: 'Accountant' })

  const ACCOUNT = {
    id: 'acct-a',
    studentId: STU_A,
    schoolId: SCHOOL_ID,
    studentName: 'Aarav Sharma',
    studentFullName: 'Aarav Sharma',
    gradeLevel: '5',
    balance: 5000,
    totalPaid: 0,
    createdAt: '2026-05-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
  }

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, {
      payments: [
        payment({
          id: 'pay-ob',
          invoiceId: null,
          studentAccountId: null,
          studentName: 'Aarav Sharma',
          invoiceNumber: undefined,
          receiptNumber: 'RCT-2082-0009',
          targets: [{ kind: 'previous_balance', studentId: STU_A, studentName: 'Aarav Sharma', asOf: '2026-04-14', amount: 500 }],
        }),
        payment({
          id: 'pay-inv',
          studentName: 'Bhavna Poudel',
          targets: [{ kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-2082-0001', studentId: STU_B, studentName: 'Bhavna Poudel', amount: 5000 }],
        }),
        // An older API row without targets names no student id: initials.
        payment({ id: 'pay-legacy', studentName: 'Chandra Thapa', receiptNumber: 'RCT-2082-0010' }),
      ],
    })
    await page.route('**/api/finance/schools/*/student-accounts**', (route: Route) => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/summary')) {
        return route.fulfill(json({ totalAccounts: 1, accountsWithBalance: 1, accountsFullyPaid: 0, totalOutstanding: 5000, totalPaid: 0, truncated: false }))
      }
      if (path.endsWith('/statement')) {
        return route.fulfill(json({ accountId: ACCOUNT.id, studentId: STU_A, schoolId: SCHOOL_ID, studentName: ACCOUNT.studentName, currency: 'NPR', periodFrom: '2026-06-01', periodTo: '2026-06-30', previousBalance: 0, lines: [], periodCharges: 0, periodPayments: 0, closingBalance: 5000, truncated: false, generatedAt: '2026-06-02T05:00:00.000Z' }))
      }
      return route.fulfill(json({ items: [ACCOUNT], hasMore: false }))
    })
  })

  test('Student Accounts rows and the account page show the student initials @smoke', async ({ page }) => {
    await page.goto('/finance/accounts?chip=all')
    await expectInitialsOf(page, 'Aarav Sharma')
    await expectNoDrawnFace(page)

    await page.goto(`/finance/accounts/${STU_A}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Aarav Sharma' })).toBeVisible()
    await expectInitialsOf(page, 'Aarav Sharma')
    await expectNoDrawnFace(page)
  })

  test('Payments names each payer beside their initials, never a drawn face @smoke', async ({ page }) => {
    // The tablet and desktop table names who paid in words (S8-01: no picture column);
    // the phone list leads each row with the student's initials.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/finance/payments')
    await expect(page.getByText('Chandra Thapa').first()).toBeVisible()
    await expectInitialsOf(page, 'Aarav Sharma')
    await expectInitialsOf(page, 'Bhavna Poudel')
    await expectNoDrawnFace(page)

    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/finance/payments/pay-ob/receipt')
    await expectInitialsOf(page, 'Aarav Sharma')
    await expectNoDrawnFace(page)
  })
})

test.describe('Avatars: people, shell and academics (TenantAdmin)', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockPeopleApi(page, {
      staff: [
        staff({ staffId: STAFF_A, firstName: 'Anita', lastSurname: 'Gurung', email: 'anita.gurung@e2e.edforge.test', userId: 'e2e-tenant-admin' }),
        staff({ staffId: STAFF_B, firstName: 'Bikash', lastSurname: 'Rai', email: 'bikash.rai@e2e.edforge.test', role: 'principal' }),
      ],
      leave: [{ ...PEOPLE_LEAVE[0], staffId: STAFF_A, staffName: 'Anita Gurung' }],
    })
    // The signed-in user is linked to Anita's staff record.
    await page.route('**/api/users/e2e-tenant-admin', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill(json({ userId: 'e2e-tenant-admin', staffId: STAFF_A, email: 'e2e-tenant-admin@e2e.edforge.local', firstName: 'E2E', lastName: 'TenantAdmin', globalRole: 'TenantAdmin', status: 'active', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }))
        : route.fallback(),
    )
  })

  test('People overview, staff directory and staff detail show staff initials @smoke', async ({ page }) => {
    await page.goto('/people')
    await expectInitialsOf(page, 'Anita Gurung')
    await expectNoDrawnFace(page)

    await page.goto('/people/leave')
    await expectInitialsOf(page, 'Anita Gurung')
    await expectNoDrawnFace(page)

    await page.goto('/people/staff')
    await expectInitialsOf(page, 'Anita Gurung')
    await expectInitialsOf(page, 'Bikash Rai')
    await expectNoDrawnFace(page)

    await page.getByText('Bikash Rai').first().click()
    // On a desktop the row opens Quick look beside the list (an aside), not a dialog.
    await expectInitialsOf(page.getByRole('complementary').filter({ hasText: 'Bikash Rai' }), 'Bikash Rai')

    await page.goto(`/people/staff/${STAFF_B}`)
    await expectInitialsOf(page, 'Bikash Rai')
    await expectNoDrawnFace(page)
  })

  test('the sidebar, Settings and account settings show the same initials for the user @smoke', async ({ page }) => {
    // The initials come from the account's own name, E2E TenantAdmin.
    await page.goto('/settings')
    // On a desktop you are at the foot of the sidebar (FS-9).
    const trigger = page.getByRole('complementary', { name: 'Navigation', exact: true }).locator('[data-account-trigger]').first()
    const account = trigger.locator('[data-avatar="initials"] [data-initials]')
    await expect(account).toHaveAttribute('data-initials', 'ET')
    await trigger.click()
    // The account menu opens beside the sidebar in a portal.
    await expect(page.getByRole('dialog').locator('[data-avatar="initials"] [data-initials]').first()).toHaveAttribute('data-initials', 'ET')
    await expect(page.locator('main [data-avatar="initials"] [data-initials]').first()).toHaveAttribute('data-initials', 'ET')
    await expectNoDrawnFace(page)

    await page.goto('/settings/account')
    await expect(page.locator('main [data-avatar="initials"] [data-initials]').first()).toHaveAttribute('data-initials', 'ET')
    await expectNoDrawnFace(page)
  })

  test('Academics students list and classroom People tab show student initials @smoke', async ({ page }) => {
    await mockAcademicsApi(page, {
      students: [
        { ...ACADEMICS_ROSTER[0], id: STU_A, studentId: STU_A },
        { ...ACADEMICS_ROSTER[1], id: STU_B, studentId: STU_B },
      ],
    })
    await page.goto('/academics/students')
    await expectInitialsOf(page, 'Aarav Sharma')
    await expectInitialsOf(page, 'Bhavna Poudel')
    await expectNoDrawnFace(page)

    await page.goto(`/academics/classrooms/${ACADEMICS_SECTION_ID}?tab=people`)
    await expectInitialsOf(page, 'Aarav Sharma')
    await expectNoDrawnFace(page)
  })
})
