// spec: Academics setup SET-B12 / SET-C2 (#990)
// seed: e2e/tests/seed.spec.ts
//
// The calendar opens on the scope the role needs (SET-B12a): a teacher on Day,
// a principal on Week, and Term is one tap away. Mocked with the school at
// scale, never a live tenant. Written and run against the local dev server.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

async function openAs(page: Page, role: 'Teacher' | 'Principal') {
  await freezeSchoolDay(page)
  await mockSchoolAtScale(page, role, { today: SCHOOL_DAY })
  await page.goto('/calendar')
}

test.describe('calendar scope by role — SET-B12a', () => {
  test.use({ role: 'Teacher' })

  test('a teacher opens on Day with the classes lens', async ({ page }) => {
    await openAs(page, 'Teacher')
    const views = page.getByRole('radiogroup', { name: 'View' })
    await expect(views.getByRole('radio', { name: 'Day' })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('button', { name: 'Calendars' }).click()
    const lens = page.getByRole('dialog', { name: 'Month and calendars' }).getByRole('radiogroup', { name: 'Lens' })
    await expect(lens.getByRole('radio', { name: 'My classes' })).toHaveAttribute('aria-checked', 'true')
  })
})

test.describe('calendar scope by role — principal', () => {
  test.use({ role: 'Principal' })

  test('a principal opens on Week and Term is one tap away', async ({ page }) => {
    await openAs(page, 'Principal')
    const views = page.getByRole('radiogroup', { name: 'View' })
    await expect(views.getByRole('radio', { name: 'Week' })).toHaveAttribute('aria-checked', 'true')
    await views.getByRole('radio', { name: 'Term' }).click()
    await expect(views.getByRole('radio', { name: 'Term' })).toHaveAttribute('aria-checked', 'true')
    await expect(page).toHaveURL(/view=schedule/)
    await page.getByRole('button', { name: 'Calendars' }).click()
    const lens = page.getByRole('dialog', { name: 'Month and calendars' }).getByRole('radiogroup', { name: 'Lens' })
    await expect(lens.getByRole('radio', { name: 'Whole school' })).toHaveAttribute('aria-checked', 'true')
  })
})
