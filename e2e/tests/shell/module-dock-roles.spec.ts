import { expect, type Page } from '@playwright/test'
import { test } from '../../fixtures/test'
import type { E2ERole } from '../../fixtures/role-data.mjs'

// Design 2.0.2: an Academics page draws Academics' places for every role, behind the Today circle, the
// teacher's own Classes and Students included. A page with a job lays it over them (DK-16); these have none
// for these roles, so the places show.

const ROLES: E2ERole[] = ['Teacher', 'Nurse', 'Counselor', 'Staff', 'Accountant', 'VicePrincipal']
const PAGES = [
  ['/academics/students', 'Students'],
  ['/academics/classrooms', 'Classes'],
  ['/academics/exams', 'Exams'],
] as const

const places = (page: Page) => page.locator('[data-dock="module"]').getByRole('group', { name: 'Academics', exact: true })

for (const role of ROLES) {
  test.describe(role, () => {
    test.use({ role })
    for (const [path, lit] of PAGES) {
      test(`${path} draws Academics' places with ${lit} lit @phone`, async ({ page }) => {
        await page.goto(path)
        await expect(page.locator('[data-dock="module"]').getByRole('button', { name: 'Today', exact: true })).toBeVisible()
        await expect(places(page).getByRole('link')).toHaveText([/^Overview/, /^Students/, /^Classes/, /^Exams/])
        await expect(places(page).getByRole('link', { name: lit, exact: true })).toHaveAttribute('aria-current', 'page')
      })
    }
  })
}

test.describe('iPad', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true })
  for (const role of ROLES) {
    test.describe(role, () => {
      test.use({ role })
      test('the Students list draws Academics\' places, then search and the account circle', async ({ page }) => {
        await page.goto('/academics/students')
        await expect(places(page).getByRole('link')).toHaveText([/^Overview/, /^Students/, /^Classes/, /^Exams/])
        await expect(page.locator('[data-dock="module"]').getByRole('button', { name: /^Your account/ })).toBeVisible()
      })
    })
  }
})
