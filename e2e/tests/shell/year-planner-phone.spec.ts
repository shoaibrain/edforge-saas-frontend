// spec: #717 calendar plan SY-01, SY-02a, SY-05, SY-08 (QA-01)
// seed: e2e/tests/seed.spec.ts
//
// The school year page at /academics/setup/year (SET-B2). Phones: the terms
// with Done and Now, the year at a glance as twelve mini months in two
// columns, no sideways scroll at 390 and 360. Desktop: the mini months and the
// terms (@smoke), the old Settings links land on the page, and ?step=day lands
// on the School day page (SET-C1). Written, not run (GitHub Actions is refused).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'
import { expectNoHorizontalOverflow } from '../../fixtures/sheet'
import { expectNoTable, expectTapTargets } from '../../fixtures/hig'

// BS 2083: 1 Baisakh = 14 Apr 2026, 30 Chaitra = 13 Apr 2027. Mangsir 2083 = 16 Nov – 15 Dec 2026.
const YEAR = { start: '2026-04-14', end: '2027-04-13' }
const TODAY = new Date('2026-12-01T06:00:00Z')

const iso = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}

/** A Sun–Fri ledger for the year, Saturdays off; the planner reads its totals as they are. */
function ledger() {
  const days: { date: string; weekday: number; calendarDate: string; isInstructionalDay: boolean; reason?: string; source: string }[] = []
  for (let d = YEAR.start; d <= YEAR.end; d = addDays(d, 1)) {
    const weekday = new Date(`${d}T00:00:00Z`).getUTCDay()
    days.push({ date: d, weekday, calendarDate: d, isInstructionalDay: weekday !== 6, ...(weekday === 6 ? { reason: 'weekend' } : {}), source: 'week' })
  }
  return {
    schoolId: E2E_TENANT.schoolId,
    academicYearId: 'year-2083',
    calendarSystem: 'bikram_sambat',
    schoolWeek: [0, 1, 2, 3, 4, 5],
    startDate: YEAR.start,
    endDate: YEAR.end,
    instructionalDays: days.filter((d) => d.isInstructionalDay).length,
    months: [],
    days,
  }
}

async function mockYear(page: Page) {
  await page.clock.setFixedTime(TODAY)
  await page.route('**/api/schools/*/academic-years', (route) =>
    route.fulfill({
      json: { items: [{ yearId: 'year-2083', name: '2083', status: 'active', isCurrent: true, startDate: YEAR.start, endDate: YEAR.end }], hasMore: false },
    }),
  )
  await page.route('**/api/schools/*/academic-years/year-2083/grading-periods**', (route) =>
    route.fulfill({
      json: {
        items: [
          { termId: 'gp-1', name: 'Term 1', sequence: 1, startDate: '2026-04-14', endDate: '2026-08-16' },
          { termId: 'gp-2', name: 'Term 2', sequence: 2, startDate: '2026-08-17', endDate: '2026-11-15' },
          { termId: 'gp-3', name: 'Term 3', sequence: 3, startDate: '2026-11-16', endDate: '2027-02-12', examStartDate: '2027-02-06', examEndDate: '2027-02-11' },
          { termId: 'gp-4', name: 'Term 4', sequence: 4, startDate: '2027-02-13', endDate: '2027-04-13' },
        ],
        hasMore: false,
      },
    }),
  )
  await page.route('**/api/academics/attendance/school-calendar**', (route) => route.fulfill({ json: ledger() }))
  await page.route('**/api/schools/*/calendar-dates**', (route) => route.fulfill({ json: { items: [], hasMore: false } }))
}

test.describe('School year page — principal', () => {
  test.use({ role: 'Principal' })

  test('the year dates wrap without printing over each other at 200% text @phone', async ({ page }) => {
    await mockYear(page)
    await page.goto('/academics/setup/year?manage=true')
    const lead = page.getByText(/school days$/).first()
    await expect(lead).toBeVisible()
    await page.addStyleTag({ content: 'html{font-size:200% !important}' })
    const [line, size] = await lead.evaluate((el) => {
      const s = getComputedStyle(el)
      return [parseFloat(s.lineHeight), parseFloat(s.fontSize)]
    })
    expect(line).toBeGreaterThan(size)
  })

  for (const width of [390, 360]) {
    test(`terms with Done and Now, the glance row, no sideways scroll at ${width} @phone`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await mockYear(page)
      await page.goto('/academics/setup/year?manage=true')
      await expect(page.getByRole('heading', { level: 1, name: 'School year 2083' })).toBeVisible()
      // The way back is the dock's Back circle (DK-16, #1558).
      await expect(page.locator('[data-dock] [data-dock-back]')).toHaveAccessibleName(/Academics/)
      const terms = page.getByRole('region', { name: 'Terms' })
      await expect(terms.getByText('Now')).toBeVisible()
      await expect(terms.getByText('Done')).toHaveCount(2)
      await expectNoTable(page)
      await expectNoHorizontalOverflow(page)
      await expectTapTargets(page.getByRole('button', { name: 'See the year as a calendar' }))
    })
  }

  test('the year at a glance shows twelve mini months in two columns @phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await mockYear(page)
    await page.goto('/academics/setup/year?manage=true')
    await page.getByRole('button', { name: 'See the year as a calendar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: '2083 at a glance' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Calendar key' })).toBeVisible()
    await expect(page.getByRole('grid')).toHaveCount(12)
    await expectNoHorizontalOverflow(page)
  })

  test('no old planner entry is left (S5-10) @phone', async ({ page }) => {
    await mockYear(page)
    await page.goto('/academics/setup/year?manage=true')
    await expect(page.getByRole('heading', { level: 1, name: 'School year 2083' })).toBeVisible()
    await expect(page.getByText(/old planner/i)).toHaveCount(0)
  })

  test('Close year… asks for 2083 typed, then opens the flow @phone', async ({ page }) => {
    await mockYear(page)
    await page.goto('/academics/setup/year?manage=true')
    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('dialog', { name: 'School year' }).getByRole('button', { name: 'Close year…' }).click()
    const confirm = page.getByRole('alertdialog', { name: 'Close 2083?' })
    await expect(confirm.getByRole('button', { name: 'Close 2083' })).toBeDisabled()
    await confirm.getByRole('textbox').fill('2083')
    await confirm.getByRole('button', { name: 'Close 2083' }).click()
    await expect(page.getByRole('dialog', { name: 'Close 2083' })).toBeVisible()
  })

  test('year page renders months and terms @smoke', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await mockYear(page)
    await page.goto('/academics/setup/year?manage=true')
    await expect(page.getByRole('heading', { level: 1, name: 'School year 2083' })).toBeVisible()
    const months = page.getByRole('region', { name: 'The year by month' })
    await expect(months.getByRole('grid')).toHaveCount(12)
    await expect(months.getByRole('region', { name: 'Mangsir 2083' })).toBeVisible()
    const terms = page.getByRole('region', { name: 'Terms' })
    for (const name of ['Term 1', 'Term 2', 'Term 3', 'Term 4']) await expect(terms.getByText(name, { exact: true })).toBeVisible()
    await expect(terms.getByText('Now')).toBeVisible()
  })
})

test.describe('School year planner — teacher', () => {
  test.use({ role: 'Teacher' })

  test('a teacher is told the year is not theirs to change @phone', async ({ page }) => {
    await mockYear(page)
    await page.goto('/academics/setup/year?manage=true')
    await expect(page.getByText(/can't change this school's year/)).toBeVisible()
  })
})

test.describe('Old school year links (QA-01)', () => {
  test.use({ role: 'TenantAdmin' })

  const landings: [string, RegExp][] = [
    ['/settings/school/year', /\/academics\/setup\/year$/],
    ['/settings/school/year?step=dates', /\/academics\/setup\/year$/],
    ['/settings/school/year?step=terms', /\/academics\/setup\/year\?panel=terms$/],
    ['/settings/school/year?step=holidays', /\/academics\/setup\/year\?panel=holidays$/],
  ]
  for (const [from, to] of landings) {
    test(`${from} lands on the school year`, async ({ page }) => {
      await mockYear(page)
      await page.goto(from)
      await expect(page).toHaveURL(to)
      // With nothing asked for it is the settings page; a step opens the planner.
      const name = from.includes('terms') || from.includes('holidays') ? 'School year 2083' : 'School year'
      await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible()
    })
  }

  test('?step=day lands on the School day page', async ({ page }) => {
    await mockYear(page)
    await page.route('**/api/schools/*/class-periods', (route) => route.fulfill({ json: { items: [], hasMore: false } }))
    await page.route('**/api/schools/*/bell-schedules', (route) => route.fulfill({ json: { items: [], hasMore: false } }))
    await page.goto('/settings/school/year?step=day')
    await expect(page).toHaveURL(/\/academics\/setup\/day$/)
  })

  // Design 2.0 moves School setup into Settings (places/decisions.json `setup-in-settings`): the
  // Academics sidebar no longer carries it, and the steps are the page's own navigation.
  test('School setup is not in the Academics sidebar; the page lists its four steps', async ({ page }) => {
    await mockYear(page)
    await page.goto('/academics/setup/year?manage=true')
    const nav = page.getByRole('complementary', { name: 'Navigation', exact: true })
    await expect(nav.getByRole('link', { name: 'Academics' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'School setup' })).toHaveCount(0)
    const steps = page.getByRole('navigation', { name: 'Setup steps' }).getByRole('link')
    await expect(steps).toHaveCount(4)
    await expect(steps.nth(0)).toHaveAttribute('href', '/academics/setup/year')
  })
})
