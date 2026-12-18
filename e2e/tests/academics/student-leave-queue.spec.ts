/**
 * The staff student-leave queue (gap 3, student-leave/queue): waiting asks,
 * the decision sheet on the school calendar, the body the server receives,
 * the stale 409, and the switch-off line.
 */
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

const pending = {
  leaveId: 'lv-1',
  schoolId: E2E_TENANT.schoolId,
  studentId: 'stu-aarav',
  fromDate: '2026-12-21',
  toDate: '2026-12-23',
  days: 3,
  category: 'family',
  reason: 'His cousin’s wedding in Pokhara.',
  status: 'pending',
  requestedVia: 'guardian',
  requestedBy: 'u-parent',
  requestedAt: '2026-12-16T05:00:00.000Z',
  version: 1,
}

async function mockQueue(page: import('@playwright/test').Page, opts: { on?: boolean; patch?: { status: number; body: unknown } } = {}) {
  const patched: unknown[] = []
  await page.route('**/api/tenants/my/settings**', (route) =>
    route.fulfill(json({ regional: { defaultCurrency: 'NPR', defaultTimezone: 'Asia/Kathmandu', defaultCalendarSystem: 'gregorian', defaultLocale: 'en-US', defaultNumberFormat: 'international', defaultWeekStartsOn: 'monday' }, featureSwitches: { acadStudentLeave: opts.on ?? true } })),
  )
  await page.route('**/api/academics/leave-requests?**', (route) => route.fulfill(json({ items: [pending] })))
  await page.route('**/api/academics/students/stu-aarav?**', (route) =>
    route.fulfill(json({ studentId: 'stu-aarav', firstName: 'Aarav', lastName: 'Sharma', gradeLevel: '9', schoolId: E2E_TENANT.schoolId })),
  )
  await page.route('**/api/academics/students/stu-aarav/leave-requests/lv-1**', async (route) => {
    patched.push(route.request().postDataJSON())
    const r = opts.patch ?? { status: 200, body: { ...pending, status: 'approved', version: 2 } }
    return route.fulfill(json(r.body, r.status))
  })
  return patched
}

test.describe('the school’s student-leave queue', () => {
  test.use({ role: 'Principal' })

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-16T03:00:00Z'))
  })

  test('lists waiting asks and approves with the contract body', async ({ page }, testInfo) => {
    const patched = await mockQueue(page)
    await page.goto('/academics/leave')
    await expect(page.getByRole('heading', { level: 1, name: 'Student leave' })).toBeVisible()
    await expect(page.getByText('1 ask is waiting for an answer.')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('queue.png'), fullPage: true })
    await page.getByRole('button', { name: /Aarav Sharma/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Aarav’s leave' })
    await expect(sheet.getByText('His cousin’s wedding in Pokhara.')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('decide.png'), fullPage: true })
    await sheet.getByRole('button', { name: /^Approve \d+ school days?$/ }).click()
    await expect.poll(() => patched.length).toBe(1)
    expect(patched[0]).toEqual({ action: 'approve', version: 1 })
  })

  test('a stale decision shows the latest with nothing to press', async ({ page }) => {
    await mockQueue(page, { patch: { status: 409, body: { code: 'LEAVE_CHANGED', message: 'changed' } } })
    await page.goto('/academics/leave')
    await page.getByRole('button', { name: /Aarav Sharma/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Aarav’s leave' })
    await sheet.getByRole('button', { name: /^Approve/ }).click()
    await expect(sheet.getByText(/Someone changed this just now/)).toBeVisible()
    await expect(sheet.getByRole('button', { name: /^Approve/ })).toHaveCount(0)
  })

  test('says so calmly when the school has leave switched off', async ({ page }) => {
    await mockQueue(page, { on: false })
    await page.goto('/academics/leave')
    await expect(page.getByText('This school doesn’t take student leave in EdForge yet.')).toBeVisible()
  })
})
