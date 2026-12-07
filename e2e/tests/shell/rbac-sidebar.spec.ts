// spec: specs/shell/rbac-sidebar.md
// seed: e2e/tests/seed.spec.ts
//
// Expected visibility is COMPUTED from the real ABAC engine so this spec
// tracks packages/abac/src/permissions.ts automatically. The nav→permission
// mapping mirrors the home module config in
// apps/shell/src/config/sidebar-modules.ts (not imported — it pulls in
// lucide-react/JSX; the four entries are stable and asserted here by label).

import { test, expect } from '../../fixtures/test'
import { can } from '../../../packages/abac/src/engine'
import type { Action, Resource } from '../../../packages/abac/src/permissions'
import { E2E_ROLES, E2E_TENANT, ROLE_USERS } from '../../fixtures/role-data.mjs'
import type { E2ERole } from '../../fixtures/role-data.mjs'
import { mockFinanceApi, pinSchoolDay } from '../../fixtures/finance'

const HOME_NAV_ITEMS: Array<{ label: string; action: Action; resource: Resource }> = [
  { label: 'Academics', action: 'view', resource: 'students' },
  { label: 'People', action: 'view', resource: 'staff' },
  { label: 'Finance', action: 'view', resource: 'billing' },
  { label: 'Settings', action: 'view', resource: 'settings' },
]

const ADMIN_HOME_ROLES: E2ERole[] = [
  'TenantAdmin',
  'Principal',
  'VicePrincipal',
  'Teacher',
  'Accountant',
  'Staff',
  'Counselor',
  'Nurse',
]

for (const role of ADMIN_HOME_ROLES) {
  test.describe(`Admin-home sidebar — ${role}`, () => {
    test.use({ role })

    test(`${role} sees exactly the permitted module entries`, async ({ page }) => {
      const user = ROLE_USERS[role]
      await page.goto('/home')
      const nav = page.getByRole('navigation', { name: 'Sidebar navigation' })
      await expect(nav).toBeVisible()

      for (const item of HOME_NAV_ITEMS) {
        const allowed = can(user, {
          action: item.action,
          resource: item.resource,
          schoolId: E2E_TENANT.schoolId,
        })
        const link = nav.getByRole('link', { name: item.label, exact: true })
        if (allowed) {
          await expect(link, `${role} should see ${item.label}`).toBeVisible()
        } else {
          await expect(link, `${role} should NOT see ${item.label}`).toHaveCount(0)
        }
      }
    })
  })
}

test.describe('Portal home — Student', () => {
  test.use({ role: 'Student' })

  test('Student home is the student portal', async ({ page }) => {
    await page.goto('/home')
    const nav = page.getByRole('navigation', { name: 'Sidebar navigation' })
    for (const label of ['My Grades', 'My Attendance', 'My Schedule']) {
      await expect(nav.getByRole('link', { name: label })).toBeVisible()
    }
    for (const label of ['Academics', 'People', 'Finance']) {
      await expect(nav.getByRole('link', { name: label, exact: true })).toHaveCount(0)
    }
  })
})

test.describe('Portal home — Parent', () => {
  test.use({ role: 'Parent' })

  test('Parent home is the family portal', async ({ page }) => {
    await page.goto('/home')
    const nav = page.getByRole('navigation', { name: 'Sidebar navigation' })
    for (const label of ['Overview', 'Grades', 'Attendance', 'Schedule', 'Fee Payments']) {
      await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible()
    }
    for (const label of ['Academics', 'People', 'Finance']) {
      await expect(nav.getByRole('link', { name: label, exact: true })).toHaveCount(0)
    }
  })

  // FIN-1.10: viewing needs billing:view only; online payments are off in V1,
  // so no Pay action is offered and no gateway list is requested.
  test('Parent fee page lists the child invoices with no Pay action @smoke', async ({ page }) => {
    await page.route('**/api/academics/students?**', (route) =>
      route.fulfill({
        json: {
          items: [{ studentId: 'stu-aarav', firstName: 'Aarav', lastName: 'Sharma', gradeLevel: '9', status: 'active' }],
        },
      }),
    )
    await page.route('**/api/finance/schools/*/invoices**', (route) =>
      route.fulfill({
        json: {
          items: [
            {
              id: 'inv-fees-1',
              invoiceNumber: 'INV-2083-0001',
              studentId: 'stu-aarav',
              status: 'issued',
              grandTotal: 4100,
              amountPaid: 0,
              amountDue: 4100,
              dueDate: '2099-01-01',
              issuedDate: '2026-11-01',
              lineItems: [],
            },
          ],
          hasMore: false,
        },
      }),
    )
    // An enabled gateway: before FIN-1.10 this alone made the page offer Pay.
    await page.route('**/api/finance/schools/*/payment-gateways**', (route) =>
      route.fulfill({ json: [{ gateway: 'khalti', displayName: 'Khalti', isEnabled: true }] }),
    )
    const gatewayRequests: string[] = []
    page.on('request', (req) => {
      if (req.url().includes('/payment-gateways')) gatewayRequests.push(req.url())
    })

    await page.goto('/parent-portal/fees')

    await expect(page.getByText('INV-2083-0001').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pay', exact: true })).toHaveCount(0)
    expect(gatewayRequests, 'the fee page should not ask for payment gateways').toEqual([])
  })
})

// FIN-1.11: finance is staff-only. A typed /finance URL shows Access Denied to
// every role without a finance-staff role. The allowlist is PINNED here, not
// computed from can(): a wrong grant in permissions.ts must fail this spec. It
// mirrors the backend FINANCE_STAFF_ROLES (Principal, VicePrincipal,
// Accountant) plus TenantAdmin.
const FINANCE_STAFF: ReadonlySet<E2ERole> = new Set<E2ERole>(['TenantAdmin', 'Principal', 'VicePrincipal', 'Accountant'])

for (const role of E2E_ROLES as E2ERole[]) {
  test.describe(`Finance URL — ${role}`, () => {
    test.use({ role })

    test(`${role} typing /finance/invoices is ${FINANCE_STAFF.has(role) ? 'let in' : 'refused'} @smoke`, async ({ page }) => {
      // The Invoices list shows the current academic year by month: the finance
      // mocks serve the year, and the day is pinned inside it.
      await pinSchoolDay(page)
      await mockFinanceApi(page)
      await page.goto('/finance/invoices')
      await expect(page.getByRole('navigation', { name: 'Sidebar navigation' })).toBeVisible()

      const denied = page.getByRole('heading', { name: 'Access Denied' })
      if (FINANCE_STAFF.has(role)) {
        // The finance module itself rendered, not merely "no denial yet".
        await expect(page.getByRole('region', { name: 'Invoices by month' })).toBeVisible()
        await expect(page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'All', exact: true })).toBeVisible()
        await expect(denied).toHaveCount(0)
      } else {
        await expect(denied).toBeVisible()
      }
    })
  })
}
