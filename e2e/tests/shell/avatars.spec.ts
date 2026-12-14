// Avatar pictures come from the same-origin /avatar/v1/<style>/<seed>.svg route,
// seeded by a hash of the person's id (shoaibrain/edforge#877). Each test checks
// the URL a surface asks for and that the picture actually loaded. The shared
// fixture also fails any test that loads an avatar from anywhere else.
import type { Locator, Page, Route } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, payment, SCHOOL_ID } from '../../fixtures/finance'
import { mockPeopleApi, PEOPLE_LEAVE, staff } from '../../fixtures/people'
import { mockAcademicsApi, ACADEMICS_ROSTER, ACADEMICS_SECTION_ID } from '../../fixtures/academics'
import { avatarUrl } from '../../../packages/ui/src/avatar'

const STU_A = 'a1a1a1a1-0000-4000-8000-000000000001'
const STU_B = 'b2b2b2b2-0000-4000-8000-000000000002'
const STAFF_A = 'c3c3c3c3-0000-4000-8000-000000000003'
const STAFF_B = 'd4d4d4d4-0000-4000-8000-000000000004'

function json(body: unknown) {
  return { status: 200, contentType: 'application/json', body: JSON.stringify(body) }
}

async function expectPicture(img: Locator, src: string | undefined) {
  await expect(img).toHaveAttribute('src', src!)
  await img.scrollIntoViewIfNeeded()
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
}

const pictureOf = (scope: Page | Locator, name: string) => scope.locator(`img[alt="${name}"][src^="/avatar/"]`).first()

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

  test('Student Accounts rows and the account page show the student picture @smoke', async ({ page }) => {
    await page.goto('/finance/accounts')
    await expectPicture(pictureOf(page, 'Aarav Sharma'), avatarUrl('student', STU_A))

    await page.goto(`/finance/accounts/${STU_A}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Aarav Sharma' })).toBeVisible()
    await expectPicture(pictureOf(page, 'Aarav Sharma'), avatarUrl('student', STU_A))
  })

  test('Payments shows the picture when the payment targets name its student, initials otherwise @smoke', async ({ page }) => {
    await page.goto('/finance/payments')
    await expect(page.getByText('Chandra Thapa').first()).toBeVisible()
    await expectPicture(pictureOf(page, 'Aarav Sharma'), avatarUrl('student', STU_A))
    await expectPicture(pictureOf(page, 'Bhavna Poudel'), avatarUrl('student', STU_B))
    await expect(page.locator('img[alt="Chandra Thapa"]')).toHaveCount(0)

    await page.goto('/finance/payments/pay-ob/receipt')
    await expectPicture(pictureOf(page, 'Aarav Sharma'), avatarUrl('student', STU_A))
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

  test('People overview, staff directory and staff detail show staff pictures @smoke', async ({ page }) => {
    await page.goto('/people')
    await expectPicture(pictureOf(page, 'Anita Gurung'), avatarUrl('staff', STAFF_A))
    await expectPicture(page.locator(`img[src="${avatarUrl('staff', STAFF_A)}"]`).first(), avatarUrl('staff', STAFF_A))

    await page.goto('/people/leave')
    await expectPicture(pictureOf(page, 'Anita Gurung'), avatarUrl('staff', STAFF_A))

    await page.goto('/people/staff')
    await expectPicture(pictureOf(page, 'Anita Gurung'), avatarUrl('staff', STAFF_A))
    await expectPicture(pictureOf(page, 'Bikash Rai'), avatarUrl('staff', STAFF_B))

    await page.getByText('Bikash Rai').first().click()
    await expectPicture(pictureOf(page.getByRole('dialog'), 'Bikash Rai'), avatarUrl('staff', STAFF_B))

    await page.goto(`/people/staff/${STAFF_B}`)
    await expectPicture(pictureOf(page, 'Bikash Rai'), avatarUrl('staff', STAFF_B))
  })

  test('the header, Settings and account settings show the user picture, matching their staff record @smoke', async ({ page }) => {
    const mine = avatarUrl('staff', STAFF_A)
    await page.goto('/settings')
    const headerPicture = page.locator('header img[src^="/avatar/"]').first()
    await expectPicture(headerPicture, mine)
    await headerPicture.click()
    await expect(page.locator(`header img[src="${mine}"]`)).toHaveCount(2)
    await expect(page.locator(`main img[src="${mine}"]`).first()).toBeVisible()

    await page.goto('/settings/account')
    await expect(page.locator(`main img[src="${mine}"]`).first()).toBeVisible()
  })

  test('Academics students list and classroom People tab show student pictures @smoke', async ({ page }) => {
    await mockAcademicsApi(page, {
      students: [
        { ...ACADEMICS_ROSTER[0], id: STU_A, studentId: STU_A },
        { ...ACADEMICS_ROSTER[1], id: STU_B, studentId: STU_B },
      ],
    })
    await page.goto('/academics/students')
    await expectPicture(pictureOf(page, 'Aarav Sharma'), avatarUrl('student', STU_A))
    await expectPicture(pictureOf(page, 'Bhavna Poudel'), avatarUrl('student', STU_B))

    await page.goto(`/academics/classrooms/${ACADEMICS_SECTION_ID}?tab=people`)
    await expectPicture(pictureOf(page, 'Aarav Sharma'), avatarUrl('student', STU_A))
  })
})
