/**
 * Today › Needs you with the approvals inbox (gap 11): student leave waiting
 * and a form to review sit in the principal's list, and a kind the inbox
 * could not read stays as its own row that asks again, never a zero.
 */
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

test.describe('Today › Needs you, from the approvals inbox', () => {
  test.use({ role: 'Principal' })

  test('lists student leave and forms, and keeps an unreadable kind as a row', async ({ page }, testInfo) => {
    let reads = 0
    await page.route('**/api/tenants/my/settings**', (r) =>
      r.fulfill(json({ regional: { defaultCurrency: 'NPR', defaultTimezone: 'Asia/Kathmandu', defaultCalendarSystem: 'gregorian', defaultLocale: 'en-US', defaultNumberFormat: 'international', defaultWeekStartsOn: 'monday' }, featureSwitches: { acadApprovalsInbox: true, acadStudentLeave: true, acadGuardianForms: true } })),
    )
    await page.route('**/api/academics/approvals/inbox**', (r) => {
      reads += 1
      return r.fulfill(json({ schoolId: E2E_TENANT.schoolId, total: 3, counts: { student_leave: 2, guardian_form: 1, staff_leave: 0, results_publish: 0, finance: 0 }, items: [], unavailable: ['finance'] }))
    })
    await page.goto('/')
    await expect(page.getByText('2 student leave requests waiting')).toBeVisible()
    await expect(page.getByText('1 family form past its date to review')).toBeVisible()
    const retry = page.getByRole('button', { name: /Couldn’t check refunds just now/ })
    await expect(retry).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('needs-you.png'), fullPage: true })
    const before = reads
    await retry.click()
    await expect.poll(() => reads).toBeGreaterThan(before)
  })
})
