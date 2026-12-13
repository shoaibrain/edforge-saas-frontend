// #717 B1 People on a phone. Runs in the phone projects (@phone). Remote route — requires served remotes.
// Written with the slice; GitHub Actions is refused for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable } from '../../fixtures/hig'

test.describe('Leave on a phone (P5, P6)', () => {
  test('waiting requests first, the decision sheet, and a turn down with a reason @phone', async ({ page }) => {
    const rejects: unknown[] = []
    await page.route('**/api/staff/*/leave/*/reject', (r) => {
      rejects.push(r.request().postDataJSON())
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    })
    await mockPeopleApi(page)
    await page.goto('/people/leave')
    const requests = page.getByRole('region', { name: 'Leave requests' })
    await expect(requests.getByRole('listitem').first()).toContainText('Waiting')
    await expect(page.getByRole('group', { name: 'Days of the month' })).toHaveCount(0)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await page.getByRole('button', { name: /Gita Dahal/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Gita Dahal' })
    await sheet.getByRole('button', { name: 'Turn down' }).click()
    const confirm = page.getByRole('dialog', { name: /^Turn down Gita/ })
    await confirm.getByLabel(/Why it's turned down/).fill('Exam week')
    await confirm.getByRole('button', { name: 'Turn down' }).click()
    await expect.poll(() => rejects).toEqual([{ rejectionReason: 'Exam week' }])
  })

  test('records a morning off as half_day_am, then approves it @phone', async ({ page }) => {
    const creates: Array<Record<string, unknown>> = []
    await page.route('**/api/staff/*/leave', (r) => {
      if (r.request().method() !== 'POST') return r.fallback()
      creates.push(r.request().postDataJSON())
      return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ leaveId: 'lv-new', staffId: 'staff-anita', staffName: 'Anita Gurung' }) })
    })
    await page.route('**/api/staff/*/leave/*/approve', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
    await mockPeopleApi(page)
    await page.goto('/people/leave?rec=true&who=staff-anita')
    await page.getByRole('button', { name: 'Morning' }).click()
    await expectFieldFontSize(page)
    await page.getByRole('button', { name: /^Record .* of leave$/ }).click()
    await expect.poll(() => creates[0]?.durationType).toBe('half_day_am')
  })
})
