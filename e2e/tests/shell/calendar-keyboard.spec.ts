// spec: #717 CK-03d (keyboard), CA-03, CA-04, CA-10 (calendar execution plan §4.4, §10.4; boards N2, N3, N12)
// seed: e2e/tests/seed.spec.ts
//
// Desktop: every shortcut moves the calendar through the URL; letters do
// nothing while typing; `?` and a held ⌘ show the shortcut panel; Esc closes
// it; changes are announced in the live region. At 900 px the Calendars
// sidebar sits behind a toolbar button and Week shows as the agenda, and a
// resize keeps the view and date.
//
// The page ships behind `calendarHomes` (FL-01). These tests need the dev
// server built with VITE_CALENDAR_UI_FLAG_OVERRIDES='{"calendarHomes":"all"}'
// and skip themselves while the flag is off. Written, not yet run (CI refused).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

async function openCalendar(page: Page, query = '') {
  await page.goto(`/calendar${query}`)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  const off = (await page.getByRole('toolbar').count()) === 0
  test.skip(off, 'calendarHomes is off for this build')
}

const pressed = (page: Page, name: string) =>
  expect(page.getByRole('group', { name: 'View' }).getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')

test.describe('Calendar keyboard — principal', () => {
  test.use({ role: 'Principal' })

  test('d w m y a switch views and j k t move the date', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openCalendar(page, '?view=month&date=2083-08-05')
    for (const [key, view, label] of [
      ['w', 'week', 'Week'],
      ['d', 'day', 'Day'],
      ['y', 'year', 'Year'],
      ['a', 'schedule', 'Schedule'],
      ['m', 'month', 'Month'],
    ] as const) {
      await page.keyboard.press(key)
      await expect(page).toHaveURL(new RegExp(`view=${view}`))
      await pressed(page, label)
    }
    await page.keyboard.press('j')
    await expect(page).toHaveURL(/date=2083-09-05/)
    await page.keyboard.press('k')
    await expect(page).toHaveURL(/date=2083-08-05/)
    await page.keyboard.press('t')
    await expect(page).not.toHaveURL(/date=2083-08-05/)
    await expect(page.locator('[data-calendar-live]')).not.toBeEmpty()
  })

  test('letters do nothing while typing; / focuses search', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openCalendar(page, '?view=month')
    await page.keyboard.press('/')
    const search = page.getByRole('searchbox', { name: 'Search events' })
    await expect(search).toBeFocused()
    await page.keyboard.type('w')
    await expect(page).not.toHaveURL(/view=week/)
  })

  test('? and a held ⌘ show the shortcut panel; Esc closes it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openCalendar(page, '?view=week')
    await page.keyboard.press('Shift+Slash')
    const panel = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('term')).toHaveText(['Today', 'Day · Week · Month', 'Year · Schedule', 'Next · previous', 'Search', 'Shortcuts', 'Close'])
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await page.keyboard.down('Meta')
    await expect(panel).toBeVisible()
    await page.keyboard.up('Meta')
    await expect(panel).toBeHidden()
  })

  test('Year opens from one ledger read (N3)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const ledger: string[] = []
    page.on('request', (r) => r.url().includes('/academics/attendance/school-calendar') && ledger.push(r.url()))
    await openCalendar(page, '?view=year&date=2083-08-16')
    await expect(page.getByRole('heading', { level: 1, name: 'School year 2083' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('region', { name: 'Ashadh 2083' }).getByText(/^32 days/)).toBeVisible()
    await expect.poll(() => ledger.length).toBeGreaterThanOrEqual(1)
    expect(new Set(ledger.map((u) => new URL(u).searchParams.get('from'))).size).toBe(1)
  })
})

test.describe('Calendar by width (§10.4) — teacher', () => {
  test.use({ role: 'Teacher' })

  test('Week is the bell grid at every width; at 900 px the calendars are behind a button on Day; a resize keeps the view', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openCalendar(page, '?date=2083-08-16')
    await pressed(page, 'Day')
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Week' }).click()
    await pressed(page, 'Week')
    await expect(page.getByRole('grid', { name: 'Week' })).toBeVisible()
    await page.setViewportSize({ width: 900, height: 900 })
    await expect(page.getByRole('grid', { name: 'Week' })).toBeVisible()
    await pressed(page, 'Week')
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Day' }).click()
    await page.getByRole('button', { name: 'Calendars', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Month and calendars' })).toBeVisible()
  })
})
