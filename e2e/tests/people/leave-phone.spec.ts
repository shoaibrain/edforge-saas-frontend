// #717 B1 People on a phone. Runs in the phone projects (@phone). Remote route — requires served remotes.
// Written with the slice; GitHub Actions is refused for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { mockSampleSchool } from '../../fixtures/sample-school'
import { staffNamed } from '../../../test-utils/fixtures/sample-school'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable } from '../../fixtures/hig'

test.describe('Leave on a phone (P5)', () => {
  test('what waits, then the month by week @phone', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people/leave')
    await expect(page.getByRole('region', { name: /^Waiting for you/ }).getByRole('link', { name: /Gita Dahal/ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'This week' })).toBeVisible()
    await expect(page.getByRole('grid')).toHaveCount(0)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
  })
})

test.describe('Record leave on a phone, on the sample school', () => {
  test.use({ role: 'TenantAdmin' })

  test('records a morning off as half_day_am, then approves it @phone', async ({ page }) => {
    const paul = staffNamed('Paul Rivera')
    const creates: Array<Record<string, unknown>> = []
    const approvals: string[] = []
    await mockSampleSchool(page, { persona: 'admin' })
    await page.route('**/api/staff/*/leave', (r) => {
      if (r.request().method() !== 'POST') return r.fallback()
      creates.push(r.request().postDataJSON())
      return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ leaveId: 'lv-new', staffId: paul.id, staffName: 'Paul Rivera', status: 'pending' }) })
    })
    await page.route('**/api/staff/*/leave/*/approve', (r) => {
      approvals.push(r.request().url())
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ leaveId: 'lv-new', status: 'approved' }) })
    })
    await page.goto(`/people/leave?rec=true&who=${paul.id}`)
    await page.getByRole('radio', { name: 'Morning' }).click()
    await expectFieldFontSize(page)
    await expectNoHorizontalOverflow(page)
    await page.getByRole('button', { name: 'Record and approve half a day' }).click()
    await expect.poll(() => creates[0]?.durationType).toBe('half_day_am')
    await expect.poll(() => approvals.length).toBe(1)
  })
})
