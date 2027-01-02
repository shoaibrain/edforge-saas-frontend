// Words on the parent pages' coloured surfaces can be read in the theme that hid them.
import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

test.use({ role: 'Parent', viewport: { width: 390, height: 800 }, hasTouch: true })

async function child(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('edforge-theme', t), theme)
  await page.emulateMedia({ colorScheme: theme })
  await page.route('**/academics/students?*', (route) =>
    route.fulfill({ json: { items: [{ studentId: 'stu-aarav', firstName: 'Ava', lastName: 'Hernandez', email: '', schoolId: 's' }] } }),
  )
}

/** WCAG contrast of the element's words against a solid colour. */
function contrast(page: Page, selector: string, against: [number, number, number]) {
  return page.locator(selector).first().evaluate((el, bg) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    canvas.fillStyle = getComputedStyle(el).color
    canvas.fillRect(0, 0, 1, 1)
    const lum = (rgb: ArrayLike<number>) => {
      const [r, g, b] = [0, 1, 2].map((i) => {
        const v = rgb[i] / 255
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const [hi, lo] = [lum(canvas.getImageData(0, 0, 1, 1).data), lum(bg)].sort((a, b) => b - a)
    return (hi + 0.05) / (lo + 0.05)
  }, against)
}

test('a course name reads on its dark head in light mode', async ({ page }) => {
  await child(page, 'light')
  await page.route('**/academics/students/stu-aarav/sections?*', (route) =>
    route.fulfill({ json: [{ sectionId: 's-1', courseName: 'Science', courseCode: 'SCI-6', teacherName: 'Priya Shah' }] }),
  )
  await page.goto('/parent-portal/schedule')
  await expect(page.locator('.fp-sch-course-head h2')).toBeVisible()
  // The lightest stop of the blue head.
  expect(await contrast(page, '.fp-sch-course-head h2', [41, 56, 139])).toBeGreaterThanOrEqual(4.5)
})

test('the room line on a timetable card reads in both modes', async ({ page }) => {
  await page.route('**/schools/*/bell-schedules', (route) =>
    route.fulfill({
      json: [{ bellScheduleId: 'b-1', isDefault: true, isActive: true, classPeriods: [{ periodNumber: 1, classPeriodName: 'Period 1', startTime: '09:00', endTime: '09:45', periodType: 'class', isAcademic: true }] }],
    }),
  )
  await page.route('**/academics/students/stu-aarav/sections?*', (route) =>
    route.fulfill({ json: [{ sectionId: 's-1', periodId: 'Period 1', courseName: 'Science', room: '204', teacherName: 'Priya Shah' }] }),
  )
  for (const scheme of ['light', 'dark'] as const) {
    await child(page, scheme)
    await page.goto('/parent-portal/schedule')
    const line = '.fp-tt-block:not(.empty) span'
    await expect(page.locator(line).first()).toBeVisible()
    // The darkest card tint in light, and the page under the tint in dark.
    expect(await contrast(page, line, scheme === 'light' ? [222, 226, 245] : [39, 44, 66])).toBeGreaterThanOrEqual(4.5)
  }
})

test('the school-days note reads on the dark attendance banner in light mode', async ({ page }) => {
  await child(page, 'light')
  await page.route('**/attendance/summary?*', (route) =>
    route.fulfill({
      json: { attendanceRate: 94, markedRate: 97, coveragePct: 97, recordedDays: 60, expectedDays: 62, totalDays: 62, present: 58, absent: 2, late: 0, excused: 0 },
    }),
  )
  await page.goto('/parent-portal/attendance')
  const note = '.fp-a-hero-banner p.text-xs'
  await expect(page.locator(note)).toBeVisible()
  // The lightest stop of the green banner.
  expect(await contrast(page, note, [57, 82, 45])).toBeGreaterThanOrEqual(4.5)
})

test('the grades warning reads in dark mode, its button under the words on a phone', async ({ page }) => {
  await child(page, 'dark')
  await page.route('**/academics/students/stu-aarav/grades?*', (route) =>
    route.fulfill({ json: { grades: [{ gradeId: 'g-1', courseId: 'c-1', courseName: 'Science', letterGrade: 'D', numericGrade: 62 }] } }),
  )
  await page.route('**/grading-periods*', (route) => route.fulfill({ json: [] }))
  await page.route('**/academics/grading-policies?*', (route) => route.fulfill({ json: [] }))
  await page.goto('/parent-portal/grades')
  const banner = page.locator('.fp-signal-banner.attention')
  await expect(banner).toBeVisible()
  // A flat tint over the dark page, not the light gradient that ran to near-white.
  await expect(banner).toHaveCSS('background-image', 'none')
  // The dark page under that tint.
  expect(await contrast(page, '.fp-signal-body', [39, 36, 20])).toBeGreaterThanOrEqual(4.5)
  const words = (await banner.locator('.fp-signal-body').boundingBox())!
  const button = (await banner.getByRole('button', { name: 'How this works' }).boundingBox())!
  expect(button.y).toBeGreaterThanOrEqual(words.y + words.height)
})
