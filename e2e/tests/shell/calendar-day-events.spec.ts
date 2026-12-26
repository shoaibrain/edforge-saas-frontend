// The school's timed events (a club, a staff meeting) show on the day they are
// on, in Day, Week, Month and the term list.
// seed: e2e/tests/seed.spec.ts

import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

const event = (eventKey: string, description: string, startTime: string, more: object) => ({ eventKey, date: SCHOOL_DAY, eventType: 'school_program', description, startTime, isAllDay: false, ...more })

const ITEMS = [event('a', 'Science club', '14:30', { kind: 'club' }), event('b', 'Staff meeting', '15:00', { eventType: 'other', kind: 'staff_meeting', audience: 'faculty' })]

test.describe('calendar timed events — principal', () => {
  test.use({ role: 'Principal' })

  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    for (const view of ['day', 'week', 'month', 'schedule'] as const) {
      // A phone's month cell draws marks, not titles; the chosen day's list names them.
      test(`${view} at ${width} px names today's events`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await freezeSchoolDay(page)
        await mockSchoolAtScale(page, 'Principal', { today: SCHOOL_DAY })
        await page.route('**/api/schools/*/calendar-events**', (route) => route.fulfill({ json: { items: ITEMS, hasMore: false } }))
        await page.route('**/api/schools/*/calendar-dates?**', (route) => route.fulfill({ json: { items: [{ date: SCHOOL_DAY, calendarEvents: ITEMS }], hasMore: false } }))
        await page.goto(`/calendar?view=${view}`)
        const shown = page.locator(`[data-calendar-view="${view}"]`)
        await expect(shown.getByText('Science club').first()).toBeVisible()
        await expect(shown.getByText('Staff meeting').first()).toBeVisible()
        if (process.env.CAPTURE) await page.waitForTimeout(2000)
        if (process.env.CAPTURE) await page.screenshot({ path: `${process.env.CAPTURE}/${view}-${width}.png` })
      })
    }
  }
})
