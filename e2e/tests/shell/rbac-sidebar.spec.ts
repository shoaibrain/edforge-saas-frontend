// spec: specs/shell/rbac-sidebar.md
// seed: e2e/tests/seed.spec.ts
//
// The sidebar (1280) and the pointer tablet's folded rail (820) draw each role's places from design
// 2.0.2 (places/nav.json), PINNED here in the design's order. Each place is then gated by the real ABAC
// engine, so the expected list still tracks packages/abac/src/permissions.ts. The places mirror
// apps/shell/src/config/nav-v2.ts (not imported: it pulls in lucide-react).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { can } from '../../../packages/abac/src/engine'
import type { Action, Resource } from '../../../packages/abac/src/permissions'
import { E2E_ROLES, E2E_TENANT, ROLE_USERS } from '../../fixtures/role-data.mjs'
import type { E2ERole } from '../../fixtures/role-data.mjs'
import { mockFinanceApi, pinSchoolDay } from '../../fixtures/finance'
import { turnMessagingOn } from '../../fixtures/network'

interface Place {
  /** The link's name. */
  label: string
  permission?: { action: Action; resource: Resource }
}

const VIEW = (resource: Resource) => ({ action: 'view' as Action, resource })
const MANAGE_BILLING = { action: 'manage' as Action, resource: 'billing' as Resource }
const TODAY: Place = { label: 'Today' }
const CALENDAR: Place = { label: 'Calendar', permission: VIEW('calendar') }
// Settings opens Your profile, which every role has.
const SETTINGS: Place = { label: 'Settings' }
const STUDENTS: Place = { label: 'Students', permission: VIEW('students') }

/**
 * Design 2.0.2's places per role (places/nav.json, app/host.js sidebar): the dock's, then more, in the
 * Main list; Settings under the line. Health room has no page on
 * uat yet, so they are not drawn (config/nav-v2.ts ON_UAT and ROLE_ON_UAT).
 */
const ROLE_PLACES: Partial<Record<E2ERole, Place[]>> = {
  // Design 2.0.5: the admin's dock holds Academics; Calendar sits under the line.
  TenantAdmin: [TODAY, { label: 'Academics', permission: VIEW('students') }, { label: 'People', permission: VIEW('staff') }, { label: 'Finance', permission: VIEW('billing') }, CALENDAR, { label: 'Messages' }, SETTINGS],
  Principal: [TODAY, { label: 'Academics', permission: VIEW('students') }, { label: 'People', permission: VIEW('staff') }, CALENDAR, { label: 'Finance', permission: VIEW('billing') }, { label: 'Messages' }, SETTINGS],
  VicePrincipal: [TODAY, { label: 'Academics', permission: VIEW('students') }, { label: 'People', permission: VIEW('staff') }, CALENDAR, { label: 'Messages' }, SETTINGS],
  Staff: [TODAY, { label: 'Leave' }, { label: 'Messages' }, CALENDAR, { label: 'People', permission: VIEW('staff') }, SETTINGS],
  Teacher: [TODAY, { label: 'Classes', permission: VIEW('classes') }, STUDENTS, CALENDAR, { label: 'Messages' }, SETTINGS],
  Counselor: [TODAY, STUDENTS, CALENDAR, SETTINGS],
  Nurse: [TODAY, STUDENTS, CALENDAR, SETTINGS],
  Accountant: [
    TODAY,
    { label: 'Counter', permission: MANAGE_BILLING },
    { label: 'Accounts', permission: VIEW('billing') },
    CALENDAR,
    { label: 'Payments', permission: VIEW('billing') },
    { label: 'Bill students', permission: MANAGE_BILLING },
    { label: 'Fee setup', permission: MANAGE_BILLING },
    { label: 'Collections', permission: VIEW('billing') },
    SETTINGS,
  ],
}

const WIDTHS = [
  { width: 1280, height: 800, chrome: 'sidebar' },
  { width: 820, height: 1180, chrome: 'rail' },
] as const

const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Navigation', exact: true })
// The page's top bar sits inside <main>, so it is not a banner landmark; its name is "Global header".
const topBar = (page: Page) => page.locator('header[aria-label="Global header"]')
const crumbsOf = (page: Page) => topBar(page).getByRole('navigation', { name: 'Breadcrumb navigation' }).getByRole('listitem')

/** The sidebar's link names (a folded place is named by its aria-label, an open one by its text), without a badge's " n, need you". */
async function placeNames(page: Page): Promise<string[]> {
  const nav = sidebar(page)
  await expect(nav.getByRole('link').first()).toBeVisible()
  return nav.getByRole('link').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? e.querySelector('.sb-l')?.textContent ?? '').replace(/ [^ ]+, .*$/, '')))
}

for (const [role, places] of Object.entries(ROLE_PLACES) as Array<[E2ERole, Place[]]>) {
  for (const size of WIDTHS) {
    test.describe(`Persona ${size.chrome} — ${role} (${size.width})`, () => {
      test.use({ role, viewport: { width: size.width, height: size.height } })

      test(`${role} sees the role's places, gated by ABAC, Today lit`, async ({ page }) => {
        const user = ROLE_USERS[role]
        const expected = places.filter((p) => !p.permission || can(user, { ...p.permission, schoolId: E2E_TENANT.schoolId }))
        await turnMessagingOn(page)
        await page.goto('/home')
        const names = await placeNames(page)
        expect(names, `${role}: ${names.join(' · ')}`).toHaveLength(expected.length)
        expect(names).toEqual(expected.map((p) => p.label))
        await expect(sidebar(page).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
      })
    })
  }
}

test.describe('Persona sidebar — messaging off (1280)', () => {
  test.use({ role: 'Teacher', viewport: { width: 1280, height: 800 } })

  test('a school without messaging on has no Messages place', async ({ page }) => {
    await page.goto('/home')
    expect(await placeNames(page)).not.toContain('Messages')
  })
})

test.describe('Persona sidebar — inside a module (1280)', () => {
  test.use({ role: 'Principal', viewport: { width: 1280, height: 800 } })

  test("the principal's Academics opens in place with its pages, the page lit, the places kept", async ({ page }) => {
    await page.goto('/academics/students')
    const nav = sidebar(page)
    await expect(nav.getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/home')
    await expect(nav.getByRole('link', { name: 'Today' })).not.toHaveAttribute('aria-current', 'page')
    await expect(nav.getByRole('link', { name: 'Back to Today' })).toHaveCount(0)
    const names = await placeNames(page)
    expect(names.slice(0, 3)).toEqual(['Today', 'Academics', 'Overview'])
    expect(names.indexOf('Academics')).toBeLessThan(names.indexOf('People'))
    await expect(nav.getByRole('link', { name: 'Students', exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(nav.getByRole('link', { name: 'Curriculum' })).toHaveAttribute('href', '/academics/curriculum')
  })
})

// The account menu (FS-9): you, Display and language, Settings and Sign out,
// opened from you at the foot of the sidebar or the rail. Every role gets the
// same rows; Settings itself is gated by ABAC on arrival.
for (const role of ['TenantAdmin', 'Teacher'] as const) {
  for (const size of WIDTHS) {
    test.describe(`Account menu — ${role} (${size.width})`, () => {
      test.use({ role, viewport: { width: size.width, height: size.height } })

      test(`${role}'s account menu reads you, Display and language, Settings, Sign out`, async ({ page }) => {
        await page.goto('/home')
        await sidebar(page).getByRole('button', { name: /^Your account/ }).click()
        const menu = page.getByRole('dialog', { name: /^Your account/ })
        await expect(menu.getByRole('link', { name: new RegExp(`^E2E ${role}`) })).toHaveAttribute('href', '/settings/account')
        await expect(menu.getByRole('button', { name: /^Display and language/ })).toBeVisible()
        await expect(menu.getByRole('button', { name: /^Language/ })).toHaveCount(0)
        await expect(menu.getByRole('link', { name: 'Settings', exact: true })).toHaveAttribute('href', '/settings')
        await expect(menu.getByRole('button', { name: 'Sign out' })).toBeVisible()
        // The mocked organization has one school: no school row.
        await expect(menu.locator('[data-account-row="school"]')).toHaveCount(0)
        await page.keyboard.press('Escape')
        await expect(menu).toHaveCount(0)
      })
    })
  }
}

// A page the sidebar, dock or module places open draws no trail (the approved frames); a trail is
// only for a deeper page, and none starts at Today.
const TOP_PAGES: Array<{ role: E2ERole; path: string }> = [
  { role: 'TenantAdmin', path: '/academics/students' },
  { role: 'Teacher', path: '/academics/classrooms' },
  { role: 'Accountant', path: '/finance/accounts' },
]
for (const { role, path } of TOP_PAGES) {
  for (const size of WIDTHS) {
    test.describe(`Breadcrumb — ${role} (${size.width})`, () => {
      test.use({ role, viewport: { width: size.width, height: size.height } })

      test(`${role} on ${path} has no trail`, async ({ page }) => {
        await page.goto(path)
        await expect(topBar(page)).toBeVisible()
        await expect(topBar(page).getByRole('navigation', { name: 'Breadcrumb navigation' })).toHaveCount(0)
      })
    })
  }
}

// Settings and Calendar in the new shell (P-4, S7-11).
for (const size of WIDTHS) {
  test.describe(`Settings and Calendar chrome — TenantAdmin (${size.width})`, () => {
    test.use({ role: 'TenantAdmin', viewport: { width: size.width, height: size.height } })

    test('Settings keeps the places; the sidebar opens You / This school / Organization under it, the rail lights Settings', async ({ page }) => {
      await page.goto('/settings/school')
      const nav = sidebar(page)
      await expect(nav.getByRole('link', { name: 'Back to Today' })).toHaveCount(0)
      const names = await placeNames(page)
      if (size.chrome === 'sidebar') {
        await expect(nav.getByRole('link', { name: 'School profile' })).toHaveAttribute('aria-current', 'page')
        const first = names.indexOf('Settings') + 1
        expect(names.slice(first, first + 3)).toEqual(['Your profile', 'Preferences', 'Sign-in & security'])
        expect(names.at(-1)).toBe('Activity log')
      } else {
        await expect(nav.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
        expect(names).not.toContain('Your profile')
      }
      await expect(crumbsOf(page)).toHaveText(['Settings', /School profile$/])
    })

    test('Calendar keeps the places with Calendar lit and draws no trail', async ({ page }) => {
      await page.goto('/calendar')
      const nav = sidebar(page)
      await expect(nav.getByRole('link', { name: 'Calendar' })).toHaveAttribute('aria-current', 'page')
      await expect(nav.getByRole('link', { name: 'Back to Today' })).toHaveCount(0)
      await expect(topBar(page).getByRole('navigation', { name: 'Breadcrumb navigation' })).toHaveCount(0)
    })
  })
}

test.describe('Persona sidebar — a teacher stays on their places inside Academics (1280)', () => {
  test.use({ role: 'Teacher', viewport: { width: 1280, height: 800 } })

  test('the Students list lights Students and draws no "‹ Today"', async ({ page }) => {
    await page.goto('/academics/students')
    const nav = sidebar(page)
    await expect(nav.getByRole('link', { name: 'Students', exact: true })).toHaveAttribute('aria-current', 'page')
    await expect(nav.getByRole('link', { name: 'Back to Today' })).toHaveCount(0)
  })
})

test.describe('Portal home — Student', () => {
  test.use({ role: 'Student' })

  // Design 2.0.2 (places/nav.json): Today, Messages (no page on uat yet) and Calendar, then Settings, on every page.
  test('a student gets Today, Calendar and Settings on every page', async ({ page }) => {
    for (const path of ['/home', '/calendar']) {
      await page.goto(path)
      const nav = sidebar(page)
      for (const label of ['Today', 'Calendar', 'Settings']) {
        await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible()
      }
      await expect(nav.getByRole('link', { name: 'Home', exact: true })).toHaveCount(0)
    }
    const nav = sidebar(page)
    for (const label of ['Academics', 'People', 'Finance']) {
      await expect(nav.getByRole('link', { name: label, exact: true })).toHaveCount(0)
    }
  })
})

test.describe('Portal home — Parent', () => {
  test.use({ role: 'Parent' })

  // Design 2.0.2: Today, Fees, Messages and Calendar, then Settings. Messages has no page on uat yet, so it isn't drawn.
  test('a parent gets Today, Fees, Calendar and Settings, on Settings pages too', async ({ page }) => {
    // Sign-in lands on /home, which is the parent's Today, and it is lit there.
    await page.goto('/home')
    await expect(page).toHaveURL(/\/home$/)
    await expect(sidebar(page).getByRole('link', { name: 'Today', exact: true })).toHaveAttribute('aria-current', 'page')

    for (const path of ['/home', '/settings/account']) {
      await page.goto(path)
      const nav = sidebar(page)
      for (const label of ['Today', 'Fees', 'Calendar', 'Settings']) {
        await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible()
      }
    }
    const nav = sidebar(page)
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

// FIN-1.11: finance is staff-only. A typed /finance URL shows "You can't open Finance" to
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
      await expect(sidebar(page)).toBeVisible()

      const denied = page.getByRole('heading', { name: "You can't open Finance" })
      if (FINANCE_STAFF.has(role)) {
        // The finance module itself rendered, not merely "no denial yet".
        await expect(page.getByRole('region', { name: 'Invoices by month' })).toBeVisible()
        // "All", then "All 2" once the totals load: the count is part of the chip's name.
        await expect(page.getByRole('group', { name: 'Status' }).getByRole('button', { name: /^All( \d+)?$/ })).toBeVisible()
        await expect(denied).toHaveCount(0)
      } else {
        await expect(denied).toBeVisible()
      }
    })
  })
}
