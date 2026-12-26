// #717 B1 People on a phone. Runs in the phone projects (@phone). Remote route — requires served remotes.
// Written with the slice; GitHub Actions is refused for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectNoHorizontalOverflow, expectNoTable } from '../../fixtures/hig'

test.describe('One person on a phone (P3, P4)', () => {
  // The tabbed page shows only where the v2 frame is off; with it on, staff-profile.spec.ts covers the person.
  test.skip(!/(^|,)\s*-v2Frame\b/.test(process.env.PUBLIC_FEATURE_SWITCHES ?? ''), 'The v2 frame shows the design 2 profile; set PUBLIC_FEATURE_SWITCHES=-v2Frame to run.')
  test('back to Staff, set up rows, records push focused screens, no tab strip @phone', async ({ page }) => {
    await mockPeopleApi(page)
    await page.goto('/people/staff/staff-anita')
    await expect(page.getByRole('heading', { level: 1, name: 'Anita Gurung' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Staff/ }).first()).toHaveAttribute('href', '/people/staff')
    await expect(page.getByRole('tablist')).toHaveCount(0)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await page.getByRole('link', { name: /Sign-in and roles/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Sign-in and roles' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'What they do at school' })).toBeVisible()
    await page.goto('/people/staff/staff-anita?tab=work')
    await expect(page.getByRole('heading', { level: 1, name: 'Work and classrooms' })).toBeVisible()
    await expectNoTable(page)
  })
})
