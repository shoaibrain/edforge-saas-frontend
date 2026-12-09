// People on a phone: the same staff room page as the desktop (S10-03), in the root frame.
// Runs in the phone projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('People on a phone (S10-03)', () => {
  test('the staff room, who works today (attendance off), and the places on its side @phone', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people')
    const band = page.getByRole('region', { name: 'The staff room today' })
    await expect(band.getByText('Working today')).toBeVisible()
    await expect(band.getByRole('link', { name: 'Anita Gurung, away' })).toBeVisible()
    await expect(page.getByText('In today')).toHaveCount(0)
    await expect(page.getByText(/Coming soon|Teaching load|Not set up yet/)).toHaveCount(0)
    if ((page.viewportSize()?.height ?? 0) <= 500) {
      // On its side there is no dock: the People places follow as rows.
      const places = page.getByRole('region', { name: 'Sections' })
      await expect(places.getByRole('link', { name: /^Staff/ })).toHaveAttribute('href', '/people/staff')
      await expectTapTargets(places.getByRole('link'))
    }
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
