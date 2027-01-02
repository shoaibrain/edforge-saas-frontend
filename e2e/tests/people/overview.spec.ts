// People has no page of its own: /people opens Staff.
//
// People is a federated remote (loaded by the shell at /people/$*). Run against
// served remotes: PLAYWRIGHT_START_SERVER=1 (dev:mvp) locally, or the
// consolidated build-deploy output in CI.

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockPeopleApi } from '../../fixtures/people'

test('an old link to /people loads the remote and opens Staff @smoke', async ({ page }) => {
  await mockPeopleApi(page)
  const errors = await collectConsoleErrors(page)
  await page.goto('/people')

  await expect(page).toHaveURL(/\/people\/staff$/)
  const nav = page.getByRole('complementary', { name: 'Navigation', exact: true })
  await expect(nav.getByRole('link', { name: 'People', exact: true })).toHaveAttribute('href', '/people/staff')
  await expect(page.getByText('Anita Gurung').first()).toBeVisible()
  await expect(page.getByText(/could not be loaded|module error/i)).toHaveCount(0)

  await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
})
