// spec: #717 CA-01–CA-06 (calendar execution plan §3.1, §4.1, §4.2, §10.2; boards N6, N7, N10)
// seed: e2e/tests/seed.spec.ts
//
// Phones: /calendar is a pushed screen, opening in Term; its bar's "‹ Today"
// goes back and the dock keeps no Back circle, upright and on its side;
// Month fits without sideways scroll; the Calendars sheet lists only the
// layers the role can read; view, date and layers live in the URL and survive
// Back; a parent gets the approved Calendar's Schedule (pages/v2/calendar). /academics/calendar redirects
// to /calendar (QA-01).
//
// The page has no rollout flag (S2-11), so every test here always runs.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow, expectTapTargets } from '../../fixtures/hig'


async function openCalendar(page: Page, query = '') {
  await page.goto(`/calendar${query}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible()
}

/** A Bikram Sambat school that does or does not also show Gregorian dates; the shared mock leaves it off. */
async function dualDates(page: Page, enableDualDateDisplay: boolean) {
  await page.route('**/api/tenants/my/settings**', (route) =>
    route.fulfill({
      json: {
        regional: {
          defaultCurrency: 'NPR',
          defaultTimezone: 'Asia/Kathmandu',
          defaultCalendarSystem: 'bikram_sambat',
          defaultLocale: 'ne-NP',
          defaultNumberFormat: 'south_asian',
          defaultWeekStartsOn: 'sunday',
          enableDualDateDisplay,
        },
      },
    }),
  )
}

test.describe('Calendar on a phone — principal', () => {
  test.use({ role: 'Principal' })

  test('opens in Term as a pushed screen @phone', async ({ page }) => {
    await openCalendar(page)
    await expect(page.getByRole('link', { name: 'Today' }).first()).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Term' })).toHaveAttribute('aria-checked', 'true')
    // Kit `dock()`: a pushed screen's way back is its bar's "‹ Today"; the dock keeps no Back circle.
    await expect(page.locator('[data-dock] button[aria-label="Back"]')).toHaveCount(0)
    await expect(page.getByRole('searchbox')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('Month fits 360 px without sideways scroll, and Back restores the view and date @phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await openCalendar(page)
    await page.getByRole('radio', { name: 'Month' }).click()
    await expect(page).toHaveURL(/view=month/)
    await expect(page.getByRole('grid').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.getByRole('button', { name: 'Next month' }).first().click()
    await expect(page).toHaveURL(/date=\d{4}-\d{2}-\d{2}/)
    const withDate = page.url()
    await page.goBack()
    await expect(page).not.toHaveURL(withDate)
    await page.goForward()
    await expect(page).toHaveURL(withDate)
  })

  test('the Calendars sheet lists the readable layers and keeps the choice @phone', async ({ page }) => {
    await openCalendar(page)
    await page.getByRole('button', { name: 'Calendars' }).click()
    const sheet = page.getByRole('dialog', { name: 'Calendars' })
    await expect(sheet.getByRole('switch', { name: 'School events' })).toBeVisible()
    await expect(sheet.getByRole('switch', { name: 'Terms and exam weeks' })).toBeVisible()
    await expectTapTargets(sheet)
    await sheet.getByRole('switch', { name: 'Staff days' }).click()
    await expect(page).toHaveURL(/layers=/)
    await sheet.getByRole('button', { name: 'Done' }).click()
    await page.goto('/calendar')
    await page.getByRole('button', { name: 'Calendars' }).click()
    await expect(page.getByRole('dialog', { name: 'Calendars' }).getByRole('switch', { name: 'Staff days' })).not.toBeChecked()
  })
})

test.describe('Calendar on a phone — Day and Year', () => {
  test.use({ role: 'Principal' })

  test('Term | Day | Week | Month; Day shows the day with its status @phone', async ({ page }) => {
    await openCalendar(page, '?view=month')
    const views = page.getByRole('radiogroup', { name: 'View' })
    await expect(views.getByRole('radio')).toHaveText(['Term', 'Day', 'Week', 'Month'])
    await views.getByRole('radio', { name: 'Day' }).click()
    await expect(page).toHaveURL(/view=day/)
    await expect(page.getByRole('region', { name: /^\w+day \d+ \w+ \d{4}$/ })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    // Scrolled, the view switch sticks under the bar and takes the scroll edge (data-ef-band); the pane still never scrolls sideways.
    const scrolls = await page.locator('#main-content').evaluate((el) => {
      el.scrollTo(0, el.scrollHeight)
      return el.scrollHeight - el.clientHeight > 120
    })
    if (scrolls) await expect(page.locator('[data-ef-band]')).toHaveCount(1)
    await expectNoHorizontalOverflow(page)
  })

  test('the month title opens the Year; a month card opens that month @phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await dualDates(page, true)
    await openCalendar(page, '?view=month&date=2084-09-14')
    await expect(page.getByText(/^Dec 16, 2027 – Jan 13, 2028 · 29 days/)).toBeVisible()
    await page.getByRole('button', { name: /^Poush 2084, show the year$/ }).click()
    await expect(page).toHaveURL(/view=year/)
    const poush = page.getByRole('region', { name: 'Poush 2084' })
    await expect(poush.getByText(/^29 days · starts/)).toBeVisible()
    await expect(page.getByRole('region', { name: 'Ashadh 2084' }).getByText(/^32 days/)).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await poush.getByRole('button', { name: 'Poush 2084' }).click()
    await expect(page).toHaveURL(/view=month/)
    await expect(page).toHaveURL(/date=2084-09-/)
  })
})

test.describe('Calendar on a phone — a school with one calendar', () => {
  test.use({ role: 'Principal' })

  test('shows no Gregorian range beside the month or in the Year @phone', async ({ page }) => {
    await dualDates(page, false)
    await openCalendar(page, '?view=month&date=2084-09-14')
    const title = page.getByRole('button', { name: /^Poush 2084, show the year$/ })
    await expect(title).toBeVisible()
    await expect(page.getByText(/Dec 16, 2027/)).toHaveCount(0)
    await title.click()
    await expect(page.getByRole('region', { name: 'Poush 2084' }).getByText(/^29 days · starts/)).toBeVisible()
    await expect(page.getByText(/Dec 16, 2027/)).toHaveCount(0)
  })
})

test.describe('Calendar on a phone — accountant', () => {
  test.use({ role: 'Accountant' })

  test('has no closures layer (the ledger needs attendance:view) @phone', async ({ page }) => {
    await openCalendar(page)
    await page.getByRole('button', { name: 'Calendars' }).click()
    await expect(page.getByRole('dialog', { name: 'Calendars' }).getByRole('switch', { name: 'Closures and holidays' })).toHaveCount(0)
  })
})

test.describe('Calendar — parent', () => {
  test.use({ role: 'Parent' })

  test('says it did not load when the year comes back without its days @phone', async ({ page }) => {
    await page.route('**/api/academics/attendance/school-calendar**', (route) => route.fulfill({ json: {} }))
    await page.goto('/calendar')
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(page.getByText("This page couldn't open")).toHaveCount(0)
  })

  test('opens what is coming, with no other view @phone', async ({ page }) => {
    // The shared mock answers an unnamed read with {}, which no server sends and the page cannot draw.
    await page.route('**/api/academics/attendance/school-calendar**', (route) =>
      route.fulfill({ json: { schoolWeek: [0, 1, 2, 3, 4, 5], startDate: '2026-04-14', endDate: '2027-04-13', days: [], months: [], blocks: [], terms: [], exams: [], fees: [] } }),
    )
    await page.route('**/api/finance/schools/*/invoices**', (route) => route.fulfill({ json: { items: [] } }))
    await page.goto('/calendar?view=month')
    await expect(page.locator('[data-unit="shell-calendar-schedule"]')).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Month' })).toHaveCount(0)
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
