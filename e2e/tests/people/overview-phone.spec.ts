// #717 B1 People on a phone. Runs in the phone projects (@phone). Remote route — requires served remotes.
// Written with the slice; GitHub Actions is refused for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('People on a phone (P1)', () => {
  test('the staff count (attendance off), what needs you, and the sections @phone', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people')
    await expect(page.getByRole('region', { name: 'Staff', exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Needs you' }).getByRole('link').first()).toContainText('Left, but can still sign in')
    await expect(page.getByText('In today')).toHaveCount(0)
    await expect(page.getByRole('link', { name: /^Staff/ })).toHaveAttribute('href', '/people/staff')
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('region', { name: 'Needs you' }).getByRole('link'))
  })

  test('reads staff attendance only while the school has it on @phone', async ({ page }) => {
    const asked: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/staff-attendance')) asked.push(r.url())
    })
    await mockPeopleApi(page)
    await page.goto('/people')
    await expect(page.getByRole('region', { name: 'Staff', exact: true })).toBeVisible()
    expect(asked).toHaveLength(0)
  })
})
