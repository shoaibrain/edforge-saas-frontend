// The Calendar a staff member gets (pages/v2/calendar): what each role opens
// on, its views by tap and by key, a phone without sideways scroll, and the
// old /academics/calendar link (QA-01). Mocked with the school at scale.
//
// seed: e2e/tests/seed.spec.ts

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'
import { expectNoHorizontalOverflow } from '../../fixtures/hig'

async function openAs(page: Page, role: 'TenantAdmin' | 'Principal' | 'Teacher', query = '') {
  await freezeSchoolDay(page)
  await mockSchoolAtScale(page, role, { today: SCHOOL_DAY })
  await page.goto(`/calendar${query}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible()
}

const unit = (page: Page, view: string) => page.locator(`[data-unit="shell-calendar-${view}"]`)

test.describe('Calendar — principal', () => {
  test.use({ role: 'Principal' })

  test('opens on Day; d w m y move between the views and Term is one tap away', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openAs(page, 'Principal')
    await expect(unit(page, 'day')).toBeVisible()
    for (const [key, view] of [
      ['w', 'week'],
      ['m', 'month'],
      ['y', 'year'],
      ['d', 'day'],
    ] as const) {
      await page.keyboard.press(key)
      await expect(page).toHaveURL(new RegExp(`view=${view}`))
    }
    await page.getByRole('radio', { name: 'Term' }).click()
    await expect(page).toHaveURL(/view=term/)
    await expect(unit(page, 'term')).toBeVisible()
  })

  test('a phone opens on what is coming, and Month fits 360 px @phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await openAs(page, 'Principal')
    await expect(unit(page, 'schedule')).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.goto('/calendar?view=month')
    await expect(unit(page, 'month')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})

test.describe('Calendar — teacher', () => {
  test.use({ role: 'Teacher' })

  test('opens on Day and keeps the view when the window narrows', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openAs(page, 'Teacher')
    await expect(unit(page, 'day')).toBeVisible()
    await page.setViewportSize({ width: 900, height: 900 })
    await expect(unit(page, 'day')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})

test.describe('Old calendar link (QA-01)', () => {
  test.use({ role: 'TenantAdmin' })

  test('/academics/calendar lands on /calendar @phone', async ({ page }) => {
    await page.goto('/academics/calendar')
    await expect.poll(() => new URL(page.url()).pathname).toBe('/calendar')
    await expect(page.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible()
  })
})
