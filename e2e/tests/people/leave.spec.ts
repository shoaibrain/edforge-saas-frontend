// spec: People › Leave
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// What waits for an answer beside the month, the way to a request, and
// Record leave (who can be picked, then a create and an approval).

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { mockSampleSchool } from '../../fixtures/sample-school'
import { staffNamed } from '../../../test-utils/fixtures/sample-school'

test.describe('People › Leave', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page)
  })

  test('shows what waits, who is away today and the month @smoke', async ({ page }) => {
    await page.goto('/people/leave')
    const waiting = page.getByRole('region', { name: /^Waiting for you/ })
    await expect(waiting.getByRole('link', { name: /Gita Dahal/ })).toContainText('Training')
    await expect(waiting.getByRole('link', { name: /Dipak Basnet/ })).toContainText('Casual')
    await expect(page.getByRole('region', { name: 'Away today' }).getByRole('link', { name: /Anita Gurung/ })).toContainText('Sick')
    await expect(page.getByRole('grid')).toBeVisible()
    await page.getByRole('radio', { name: 'List' }).click()
    await expect(page.getByRole('region', { name: 'This week' })).toBeVisible()
    await expect(page.getByRole('grid')).toHaveCount(0)
  })

  test('a request opens beside the month, and is turned down there with a reason', async ({ page }) => {
    const sent: unknown[] = []
    await page.route('**/api/staff/*/leave/*/reject', (r) => {
      sent.push(r.request().postDataJSON())
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ leaveId: 'lv-dipak', status: 'rejected' }) })
    })
    await page.goto('/people/leave')
    await page.getByRole('region', { name: /^Waiting for you/ }).getByRole('link', { name: /Dipak Basnet/ }).click()
    const panel = page.getByRole('dialog', { name: 'Leave request from Dipak Basnet' })
    await expect(panel).toContainText('Casual leave')
    await expect(panel).toContainText("Sister's wedding")
    await panel.getByRole('button', { name: 'Turn down' }).click()
    await panel.getByRole('textbox', { name: /^Why/ }).fill('Exams that week')
    await panel.getByRole('button', { name: 'Turn down' }).click()
    await expect.poll(() => sent).toEqual([{ rejectionReason: 'Exams that week' }])
    await expect(panel).toHaveCount(0)
  })
})

test.describe('Record leave, on the sample school', () => {
  test.use({ role: 'TenantAdmin' })

  test('records leave someone phoned in: a create, then an approval', async ({ page }) => {
    const paul = staffNamed('Paul Rivera')
    const posts: unknown[] = []
    const approvals: string[] = []
    await mockSampleSchool(page, { persona: 'admin' })
    await page.route('**/api/staff/*/leave', (r) => {
      if (r.request().method() !== 'POST') return r.fallback()
      posts.push(r.request().postDataJSON())
      return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ leaveId: 'lv-new', staffId: paul.id, staffName: 'Paul Rivera', status: 'pending' }) })
    })
    await page.route('**/api/staff/*/leave/*/approve', (r) => {
      approvals.push(new URL(r.request().url()).pathname)
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ leaveId: 'lv-new', status: 'approved' }) })
    })
    await page.goto('/people/leave')
    await page.getByRole('button', { name: 'Record leave' }).click()
    const panel = page.getByRole('dialog', { name: 'Record leave' })
    await expect(panel).toContainText('Pick who is away')
    // The roster: a name typed finds everyone of that name, each with their department.
    await panel.getByRole('combobox', { name: 'Who' }).pressSequentially('rivera')
    await expect(page.getByRole('option')).toHaveCount(4)
    await page.getByRole('option', { name: 'Paul Rivera Middle School' }).click()
    await expect(panel).toContainText('Wednesday, Feb 10, 2027')
    await expect(panel).toContainText('Paul Rivera off today, sick.')
    await panel.getByRole('button', { name: 'Record and approve 1 day' }).click()
    await expect.poll(() => posts).toEqual([{ leaveType: 'sick', startDate: '2027-02-10', endDate: '2027-02-10', durationType: 'full_day' }])
    await expect.poll(() => approvals).toEqual([`/api/staff/${paul.id}/leave/lv-new/approve`])
    await expect(panel).toHaveCount(0)
    await expect(page.getByText('Paul Rivera is off today.')).toBeVisible()
  })
})

test.describe('A leave request, on the sample school', () => {
  test.use({ role: 'TenantAdmin' })

  test('is approved from the page, and stops waiting', async ({ page }) => {
    await mockSampleSchool(page, { persona: 'admin' })
    const approvals: string[] = []
    await page.route('**/api/staff/*/leave/*/approve', (r) => {
      approvals.push(new URL(r.request().url()).pathname)
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'approved' }) })
    })
    await page.goto('/people/leave')
    await page.getByRole('region', { name: /^Waiting for you/ }).getByRole('link', { name: /Angelina Turner/ }).click()
    const panel = page.getByRole('dialog', { name: 'Leave request from Angelina Turner' })
    await expect(panel).toContainText('Friday, Feb 12 and Tuesday, Feb 16')
    await panel.getByRole('button', { name: 'Approve 2 days' }).click()
    await expect.poll(() => approvals).toEqual([expect.stringContaining(`/api/staff/${staffNamed('Angelina Turner').id}/leave/`)])
    await expect(panel).toHaveCount(0)
  })
})

test.describe('People › Leave, iPad upright', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true })

  test('the Month and List switch stays on the screen', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people/leave')
    await expect(page.getByRole('radio', { name: 'List' })).toBeInViewport({ ratio: 1 })
  })
})
