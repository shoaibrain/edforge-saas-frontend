// The new Today no longer lists setup problems; the admin still reaches them through Settings.
import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'

test.use({ role: 'TenantAdmin' })

async function school(page: Page) {
  await mockSampleSchool(page, { persona: 'admin' })
  await page.route(/\/academics\/sections\?.*view=attention/, (r) =>
    r.fulfill({ json: { academicYearId: null, checkedDates: [], unchecked: [], items: [{ kind: 'no_teacher', severity: 'blocker', sections: [{ sectionId: 'sec-1', name: 'Grade 6 A' }] }] } }),
  )
  // The sample school has no rooms, bells or shifts to answer with yet.
  await page.route(/\/api\/schools\/[^/]+\/(bell-schedules|locations)(\?|$)/, (r) => r.fulfill({ json: { items: [], hasMore: false } }))
  await page.route(/\/api\/schools\/[^/]+\/shift-profile/, (r) => r.fulfill({ json: { shifts: [], assignments: [] } }))
}

for (const [screen, tag] of [['a phone', ' @phone'], ['a desktop', '']] as const) {
  test(`the admin reaches setup problems from Today on ${screen}${tag}`, async ({ page }) => {
    await school(page)
    await page.goto('/home')
    // Setup is under Settings: in the sidebar on a desktop, behind the account circle on a phone.
    if (tag) await page.getByRole('button', { name: /^Your account/ }).click()
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await page.getByRole('link', { name: /School setup/ }).first().click()
    await expect(page).toHaveURL(/\/academics\/setup$/)
    await expect(page.getByRole('main').getByText('1 class has no teacher yet')).toBeVisible()
  })
}
