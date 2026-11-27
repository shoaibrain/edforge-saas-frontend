// spec: specs/people/staff-wizard.md
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// People › Add staff: one task page. The create goes to POST /staff, or to
// POST /staff/with-user when the login is sent now; classrooms are never part
// of it.

import { test, expect } from '../../fixtures/test'
import { captureStaffWrites, mockPeopleApi } from '../../fixtures/people'

test.describe('People › Add staff', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page)
  })

  test('adds a teacher without a login @smoke', async ({ page }) => {
    const writes = await captureStaffWrites(page)
    await page.goto('/people/staff/new')
    await expect(page.getByRole('heading', { name: 'Add staff', level: 1 })).toBeVisible()

    await page.getByLabel('First name').fill('Sabina')
    await page.getByLabel('Last name').fill('Shrestha')
    await page.getByRole('radio', { name: 'Teacher', exact: true }).click()
    await page.getByLabel('Job title').fill('Nepali')
    await page.getByRole('textbox', { name: /^Email/ }).fill('sabina.shrestha@e2e.edforge.test')
    await expect(page.getByText('Classrooms come later, from their profile, once the timetable is set.')).toBeVisible()
    await page.getByRole('button', { name: 'Add staff', exact: true }).click()

    await expect.poll(() => writes.staffCreates.length).toBe(1)
    expect(writes.staffCreates[0]).toMatchObject({ firstName: 'Sabina', lastSurname: 'Shrestha', role: 'teacher', title: 'Nepali' })
    expect(writes.staffWithUserCreates).toHaveLength(0)
    await expect(page).toHaveURL(/\/people\/staff\/staff-created/)
  })

  test('sends the login with the create when Send now is picked', async ({ page }) => {
    const writes = await captureStaffWrites(page)
    await page.goto('/people/staff/new')
    await page.getByLabel('First name').fill('Ram')
    await page.getByLabel('Last name').fill('Thapa')
    await page.getByRole('radio', { name: 'Librarian' }).click()
    await page.getByRole('textbox', { name: /^Email/ }).fill('ram.thapa@e2e.edforge.test')
    await page.getByRole('radio', { name: 'Send now' }).click()
    await expect(page.getByText(/Signs in as Staff, from the job/)).toBeVisible()
    await page.getByRole('button', { name: 'Add and send login' }).click()

    await expect.poll(() => writes.staffWithUserCreates.length).toBe(1)
    expect(writes.staffWithUserCreates[0]).toMatchObject({ role: 'librarian', createUserAccount: true, globalRole: 'TenantUser' })
  })
})
