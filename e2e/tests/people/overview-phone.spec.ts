// People on a phone: the same staff room page as the desktop (S10-03), in the root frame.
// Runs in the phone projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('People on a phone (S10-03)', () => {
  test('the staff room, who works today (attendance off), with People in the dock @phone', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people')
    const band = page.getByRole('region', { name: 'The staff room today' })
    await expect(band.getByText('Working today')).toBeVisible()
    await expect(band.getByText(/Anita Gurung \(sick\)/)).toBeVisible()
    await expect(page.getByText('In today')).toHaveCount(0)
    await expect(page.getByText(/Coming soon|Teaching load|Not set up yet/)).toHaveCount(0)
    // The dock is the same on every page, upright or on its side, and People opens the staff list: no place rows on the page.
    await expect(page.getByRole('region', { name: 'Sections' })).toHaveCount(0)
    const places = page.getByRole('navigation', { name: 'Main' }).getByRole('link')
    await expect(places.filter({ hasText: /^People/ })).toHaveAttribute('href', '/people/staff')
    await expectTapTargets(places)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
  })

  test('reads staff attendance only while the school has it on @phone', async ({ page }) => {
    const asked: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/staff-attendance')) asked.push(r.url())
    })
    await mockPeopleApi(page)
    await page.goto('/people')
    await expect(page.getByRole('region', { name: 'The staff room today' }).getByText('Working today')).toBeVisible()
    expect(asked).toHaveLength(0)
  })
})
