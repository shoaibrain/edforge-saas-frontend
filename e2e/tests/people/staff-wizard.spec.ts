// spec: specs/people/staff-wizard.md
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// People › Add staff: one task page. The create goes to POST /staff/with-user
// while the login is given (the default), or to POST /staff when it is left
// for later.

import { test, expect } from '../../fixtures/test'
import { captureStaffWrites, mockPeopleApi } from '../../fixtures/people'

test.describe('People › Add staff', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page)
    // Nobody holds the email typed.
    await page.route('**/api/staff/by-email?**', (r) => r.fulfill({ status: 404, json: { message: 'No staff member found' } }))
  })

  test('adds a teacher without a login @smoke', async ({ page }) => {
    const writes = await captureStaffWrites(page)
    await page.goto('/people/staff/new')
    await expect(page.getByRole('heading', { name: 'Add staff', level: 1 })).toBeVisible()

    await page.getByLabel('Full name').fill('Sabina Shrestha')
    await page.getByRole('radio', { name: 'Teacher', exact: true }).click()
    await page.getByLabel('Subject').fill('Nepali')
    await page.getByLabel('Work email').fill('sabina.shrestha@e2e.edforge.test')
    await expect(page.getByRole('radio', { name: 'Yes', exact: true })).toBeChecked()
    await page.getByRole('radio', { name: 'Later', exact: true }).click()
    await page.getByRole('button', { name: 'Add Sabina as a teacher' }).click()

    await expect.poll(() => writes.staffCreates.length).toBe(1)
    expect(writes.staffCreates[0]).toMatchObject({ firstName: 'Sabina', lastSurname: 'Shrestha', role: 'teacher', title: 'Nepali' })
    expect(writes.staffWithUserCreates).toHaveLength(0)
    await expect(page).toHaveURL(/\/people\/staff\/staff-created/, { timeout: 10_000 })
  })

  test('sends the login with the create unless it is left for later', async ({ page }) => {
    const writes = await captureStaffWrites(page)
    await page.goto('/people/staff/new')
    await page.getByLabel('Full name').fill('Ram Thapa')
    await page.getByRole('radio', { name: 'Librarian' }).click()
    await page.getByLabel('Work email').fill('ram.thapa@e2e.edforge.test')
    await expect(page.getByText(/They sign in as staff with ram\.thapa@e2e\.edforge\.test\. An invite goes/)).toBeVisible()
    await page.getByRole('button', { name: 'Add Ram as a librarian' }).click()

    await expect.poll(() => writes.staffWithUserCreates.length).toBe(1)
    expect(writes.staffWithUserCreates[0]).toMatchObject({ role: 'librarian', createUserAccount: true, globalRole: 'TenantUser' })
  })
})
