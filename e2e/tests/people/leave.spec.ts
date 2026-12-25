// spec: People › Leave
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// What waits for an answer beside the month, the way to a request, and
// Record leave (a create and an approval).

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'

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

  test('a request opens the person\'s own leave, where it is answered', async ({ page }) => {
    await page.goto('/people/leave')
    await page.getByRole('region', { name: /^Waiting for you/ }).getByRole('link', { name: /Dipak Basnet/ }).click()
    await expect(page).toHaveURL(/\/people\/staff\/staff-dipak\?tab=leave/)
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

test.describe('People › Leave, iPad upright', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true })

  test('the Month and List switch stays on the screen', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people/leave')
    await expect(page.getByRole('radio', { name: 'List' })).toBeInViewport({ ratio: 1 })
  })
})
