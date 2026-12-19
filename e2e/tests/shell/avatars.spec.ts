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

/**
 * The person's picture: an image named for them, or a silent one (alt="") when
 * their name is written beside it (Avatar `decorative`, so it is not read
 * twice) — then the name must be on the picture's own row or link (its text,
 * aria-label or title), a few levels up.
 */
const pictureOf = (scope: Page | Locator, name: string, src: string | undefined) =>
  scope
    .locator(`xpath=//img[@src="${src}"][@alt="${name}" or (@alt="" and ancestor::*[position() <= 4][contains(normalize-space(.), "${name}") or contains(@aria-label, "${name}") or @title="${name}"])]`)
    .first()

const expectPictureOf = (scope: Page | Locator, name: string, src: string | undefined) => expectPicture(pictureOf(scope, name, src), src)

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
    // Taken today by the signed-in accountant: Payments opens on "Today, mine". A day with no payment
    // yet opens on the counter (payments.html `empty`), which lists nobody.
    const today = new Date().toISOString()
    await mockFinanceApi(page, {
      payments: [
        payment({
          id: 'pay-ob',
          paidAt: today,
          createdAt: today,
          invoiceId: null,
          studentAccountId: null,
          studentName: 'Aarav Sharma',
          invoiceNumber: undefined,
          receiptNumber: 'RCT-2082-0009',
          targets: [{ kind: 'previous_balance', studentId: STU_A, studentName: 'Aarav Sharma', asOf: '2026-04-14', amount: 500 }],
        }),
        payment({
          id: 'pay-inv',
          paidAt: today,
          createdAt: today,
          studentName: 'Bhavna Poudel',
          targets: [{ kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-2082-0001', studentId: STU_B, studentName: 'Bhavna Poudel', amount: 5000 }],
        }),
        // An older API row without targets names no student id: initials.
        payment({ id: 'pay-legacy', paidAt: today, createdAt: today, studentName: 'Chandra Thapa', receiptNumber: 'RCT-2082-0010' }),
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
    await expectPictureOf(page, 'Aarav Sharma', avatarUrl('student', STU_A))

    await page.goto(`/finance/accounts/${STU_A}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Aarav Sharma' })).toBeVisible()
    await expectPictureOf(page, 'Aarav Sharma', avatarUrl('student', STU_A))
  })

  test('Payments shows the picture when the payment targets name its student, initials otherwise @smoke', async ({ page }) => {
    // The tablet and desktop table names who paid in words (S8-01: no picture column);
    // the phone list leads each row with the student's picture.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/finance/payments')
    await expect(page.getByText('Chandra Thapa').first()).toBeVisible()
    await expectPictureOf(page, 'Aarav Sharma', avatarUrl('student', STU_A))
    await expectPictureOf(page, 'Bhavna Poudel', avatarUrl('student', STU_B))
    await expect(page.locator('xpath=//img[starts-with(@src, "/avatar/")][ancestor::*[position() <= 3][contains(normalize-space(.), "Chandra Thapa")]]')).toHaveCount(0)

    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/finance/payments/pay-ob/receipt')
    await expectPictureOf(page, 'Aarav Sharma', avatarUrl('student', STU_A))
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
    await expectPictureOf(page, 'Anita Gurung', avatarUrl('staff', STAFF_A))
    await expectPicture(page.locator(`img[src="${avatarUrl('staff', STAFF_A)}"]`).first(), avatarUrl('staff', STAFF_A))

    await page.goto('/people/leave')
    await expectPictureOf(page, 'Anita Gurung', avatarUrl('staff', STAFF_A))

    await page.goto('/people/staff')
    await expectPictureOf(page, 'Anita Gurung', avatarUrl('staff', STAFF_A))
    await expectPictureOf(page, 'Bikash Rai', avatarUrl('staff', STAFF_B))

    await page.getByText('Bikash Rai').first().click()
    // On a desktop the row opens Quick look beside the list (an aside), not a dialog.
    await expectPictureOf(page.getByRole('complementary').filter({ hasText: 'Bikash Rai' }), 'Bikash Rai', avatarUrl('staff', STAFF_B))

    await page.goto(`/people/staff/${STAFF_B}`)
    await expectPictureOf(page, 'Bikash Rai', avatarUrl('staff', STAFF_B))
  })

  test('the sidebar, Settings and account settings show the user picture, matching their staff record @smoke', async ({ page }) => {
    const mine = avatarUrl('staff', STAFF_A)
    await page.goto('/settings')
    // On a desktop you are at the foot of the sidebar (FS-9).
    const accountPicture = page.getByRole('complementary', { name: 'Navigation', exact: true }).locator('[data-account-trigger] img[src^="/avatar/"]').first()
    await expectPicture(accountPicture, mine)
    await accountPicture.click()
    // The account menu opens beside the sidebar in a portal.
    await expect(page.getByRole('dialog').locator(`img[src="${mine}"]`).first()).toBeVisible()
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
    await expectPictureOf(page, 'Aarav Sharma', avatarUrl('student', STU_A))
    await expectPictureOf(page, 'Bhavna Poudel', avatarUrl('student', STU_B))

    await page.goto(`/academics/classrooms/${ACADEMICS_SECTION_ID}?tab=people`)
    await expectPictureOf(page, 'Aarav Sharma', avatarUrl('student', STU_A))
  })
})
