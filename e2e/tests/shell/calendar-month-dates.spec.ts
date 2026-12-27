// spec: uat-live F-L6. A band on the month view never covers a day's dates,
// the BS number or the Gregorian one under it.
// seed: e2e/tests/seed.spec.ts

import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

const after = (days: number) => new Date(Date.parse(`${SCHOOL_DAY}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

test.describe('month view dates — principal', () => {
  test.use({ role: 'Principal' })

  for (const [width, height] of [
    [1440, 900],
    [1180, 820],
    [820, 1180],
  ] as const) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test(`bands start below the dates at ${width} px, ${colorScheme}`, async ({ page }) => {
        await page.setViewportSize({ width, height })
        await page.emulateMedia({ colorScheme })
        await freezeSchoolDay(page)
        await mockSchoolAtScale(page, 'Principal', { today: SCHOOL_DAY })
        await page.route('**/api/academics/attendance/school-calendar**', (route) =>
          route.fulfill({
            json: {
              days: [],
              months: [],
              blocks: [],
              exams: [
                { examId: 'a', examName: 'Unit test week', startDate: SCHOOL_DAY, endDate: after(10) },
                { examId: 'b', examName: 'Practical exams', startDate: after(1), endDate: after(3) },
              ],
            },
          }),
        )
        await page.goto('/calendar?view=month')
        await expect(page.locator('[data-variant="band"]').first()).toBeVisible()

        const covered = await page.getByRole('grid').evaluate((grid) => {
          const bands = [...grid.querySelectorAll('[data-variant="band"]')].map((band) => band.getBoundingClientRect())
          return [...grid.querySelectorAll('[data-day]')].flatMap((cell) => {
            const dates = cell.firstElementChild!.getBoundingClientRect()
            const hit = bands.some((b) => b.left < dates.right - 1 && b.right > dates.left + 1 && b.top < dates.bottom - 0.5 && b.bottom > dates.top + 0.5)
            return hit ? [cell.getAttribute('data-day')] : []
          })
        })
        expect(covered).toEqual([])
      })
    }
  }
})
