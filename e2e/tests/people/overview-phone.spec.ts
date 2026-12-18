// People on a phone: the same overview as the desktop (P5), in the root frame, one column.
// Runs in the phone projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'

// Open every day, so the run's weekday never makes it a closed day.
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('People on a phone (S10-03)', () => {
  test('the staff room, who works today (attendance off), with the People places in the dock @phone', async ({ page }) => {
    await mockPeopleApi(page, { schoolDays: EVERY_DAY })
    await page.goto('/people')
    await expect(page.getByRole('heading', { level: 2, name: /are working today\./ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Staff room today' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Away today' }).getByRole('link', { name: /Anita Gurung/ })).toContainText('Sick leave')
    await expect(page.getByRole('region', { name: 'Waiting on you' }).getByRole('button')).toHaveCount(0)
    await expect(page.getByText(/Coming soon|Teaching load|Not set up yet/)).toHaveCount(0)
    // The People places are in the dock, upright or on its side: no place rows on the page.
    await expect(page.getByRole('region', { name: 'Sections' })).toHaveCount(0)
    const places = page.getByRole('navigation', { name: 'People sections' })
    await expect(places.getByRole('link', { name: /^Staff/ })).toHaveAttribute('href', '/people/staff')
    await expectTapTargets(places.getByRole('link'))
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
  })

  test('reads staff attendance only while the school has it on @phone', async ({ page }) => {
    const asked: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/staff-attendance')) asked.push(r.url())
    })
    await mockPeopleApi(page, { schoolDays: EVERY_DAY })
    await page.goto('/people')
    await expect(page.getByRole('heading', { level: 2, name: /are working today\./ })).toBeVisible()
    expect(asked).toHaveLength(0)
  })
})
