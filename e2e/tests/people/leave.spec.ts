// spec: People › Leave board
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// The month strip, the waiting requests with inline answers, and Record leave
// (a create and an approval).

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'

test.describe('People › Leave', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page)
  })

  test('shows the month and the requests waiting for an answer @smoke', async ({ page }) => {
    await page.goto('/people/leave')
    await expect(page.getByRole('group', { name: 'Days of the month' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Waiting 2$/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('row', { name: /Gita Dahal/ })).toContainText('Training')
    await expect(page.getByRole('row', { name: /Dipak Basnet/ })).toContainText('Casual')
  })

  test('turns a request down with a reason from the quick look', async ({ page }) => {
    const rejects: unknown[] = []
    await page.route('**/api/staff/*/leave/*/reject', (r) => {
      rejects.push(r.request().postDataJSON())
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    })
    await page.goto('/people/leave')
    // Someone is already away on those days, so the row asks for a review first.
    await page.getByRole('row', { name: /Dipak Basnet/ }).getByRole('button', { name: 'Review' }).click()
    const look = page.getByRole('complementary', { name: 'Leave request' })
    await look.getByRole('button', { name: 'Turn down' }).click()
    await look.getByLabel(/Why it's turned down/).fill('Exam week')
    await look.getByRole('button', { name: 'Turn down' }).click()
    await expect.poll(() => rejects).toEqual([{ rejectionReason: 'Exam week' }])
  })

  test('records leave someone phoned in: a create, then an approval', async ({ page }) => {
    const posts: unknown[] = []
    const approvals: string[] = []
    await page.route('**/api/staff/*/leave', (r) => {
      if (r.request().method() !== 'POST') return r.fallback()
      posts.push(r.request().postDataJSON())
      return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ leaveId: 'lv-new', staffId: 'staff-prakash', staffName: 'Prakash Adhikari' }) })
    })
    await page.route('**/api/staff/*/leave/*/approve', (r) => {
      approvals.push(new URL(r.request().url()).pathname)
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    })
    await page.goto('/people/leave')
    await page.getByRole('button', { name: 'Record leave' }).click()
    const form = page.getByRole('complementary', { name: 'Record leave' })
    await form.getByRole('combobox').click()
    await page.getByRole('option', { name: 'Prakash Adhikari' }).click()
    await form.getByRole('button', { name: 'Record and approve' }).click()
    await expect.poll(() => posts.length).toBe(1)
    expect(posts[0]).toMatchObject({ leaveType: 'sick', durationType: 'full_day' })
    await expect.poll(() => approvals).toEqual(['/api/staff/staff-prakash/leave/lv-new/approve'])
  })
})
