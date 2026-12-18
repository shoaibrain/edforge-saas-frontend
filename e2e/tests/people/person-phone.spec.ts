// P4 Staff profile: one profile at every width, shaped by who is looking (D-19).
// The @phone test runs in the phone projects; the others on the desktop. Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectNoHorizontalOverflow } from '../../fixtures/hig'

test.describe('Staff profile on a phone (P4)', () => {
  test('back to Staff, the same tabs as a desktop, actions under the head @phone', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people/staff/staff-anita')
    await expect(page.getByRole('heading', { level: 1, name: 'Anita Gurung' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Staff/ }).first()).toHaveAttribute('href', '/people/staff')
    await expect(page.getByRole('tab')).toHaveText(['Overview', 'Work', 'Leave', 'Records', 'Sign-in'])
    await expect(page.getByRole('link', { name: 'Message' }).first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.getByRole('tab', { name: 'Records' }).click()
    await expect(page).toHaveURL(/tab=records/)
    await expect(page.getByRole('heading', { name: 'Personal record' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})

test.describe('Staff profile: who sees what (D-19)', () => {
  test('an organization admin sees every tab, the private groups and Edit details', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people/staff/staff-anita')
    await expect(page.getByRole('heading', { level: 1, name: 'Anita Gurung' })).toBeVisible()
    await expect(page.getByRole('tab')).toHaveText(['Overview', 'Work', 'Leave', 'Records', 'Sign-in'])
    await expect(page.getByRole('button', { name: 'Edit details' })).toBeVisible()
    await expect(page.getByText('Mobile', { exact: true })).toBeVisible()
  })

  test.describe('a teacher on a colleague', () => {
    test.use({ role: 'Teacher' })
    test('sees Overview and Work only, with no mobile and no actions but Message', async ({ page }) => {
      await mockPeopleApi(page)
      await page.goto('/people/staff/staff-bikash?tab=records')
      await expect(page.getByRole('heading', { level: 1, name: 'Bikash Rai' })).toBeVisible()
      await expect(page.getByRole('tab')).toHaveText(['Overview', 'Work'])
      await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
      await expect(page.getByText('Mobile', { exact: true })).toHaveCount(0)
      await expect(page.getByText(/Only the school's leaders/)).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Edit details' })).toHaveCount(0)
      await expect(page.getByRole('link', { name: 'Message' })).toBeVisible()
    })
  })
})
