// #717 B1 People on a phone. Runs in the phone projects (@phone). Remote route — requires served remotes.
// Written with the slice; GitHub Actions is refused for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('People on a phone (P1, board E1 upright)', () => {
  test('the staff count (attendance off), what needs you, and the sections @phone', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people')
    const needs = page.getByRole('region', { name: 'Needs you' })
    if ((page.viewportSize()?.height ?? 0) > 500) {
      // Upright, board E1: who is on staff stands in for In today, and who can't sign in leads Needs you (PE-1).
      await expect(page.getByText('On staff', { exact: true })).toBeVisible()
      await expect(needs.getByRole('link').first()).toContainText('can’t sign in: invite them')
      await expect(needs.getByRole('link').first()).toHaveAttribute('href', '/people/staff')
      await expect(page.getByText(/Coming soon|Teaching load/)).toHaveCount(0)
    } else {
      await expect(page.getByRole('region', { name: 'Staff', exact: true })).toBeVisible()
      await expect(needs.getByRole('link').first()).toContainText('Left, but can still sign in')
      await expect(page.getByRole('link', { name: /^Staff/ })).toHaveAttribute('href', '/people/staff')
    }
    await expect(page.getByText('In today')).toHaveCount(0)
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
    await expect(page.getByRole('region', { name: 'Needs you' })).toBeVisible()
    expect(asked).toHaveLength(0)
  })
})
