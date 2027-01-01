// A student another class holds carries a chip on the roll. The name must stay
// whole beside it from a phone to a wide desktop (at about 1044px it was
// squeezed down to initials), and marking someone Absent must move no row. This is the old list, the way back while
// the drawn page is new: the drawn page has no chip yet. Remote route, so it needs the served remotes.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi, switchToOldAttendanceList, ACADEMICS_SECTION_ID } from '../../fixtures/academics'

const NAMES = [
  'Bartholomew Featherstonehaugh',
  'Anastasia Konstantinopoulou',
  'Maximiliano Villanueva-Ortega',
  'Persephone Winterbottom',
  'Alexandria Montgomery-Fitzgerald',
  'Christopher Vandenberghe',
]
const STUDENTS = Array.from({ length: 24 }, (_, i) => ({
  studentId: `stu-${i + 1}`,
  studentName: NAMES[i % NAMES.length]!,
  studentNumber: `N-${i + 1}`,
  rollNumber: String(i + 1),
}))

const WIDTHS = [375, 768, 834, 1024, 1044, 1180, 1280, 1440, 1920]

async function openRoll(page: Page, width: number, locked: boolean) {
  await page.setViewportSize({ width, height: 900 })
  await switchToOldAttendanceList(page)
  await mockAcademicsApi(page)
  await page.route('**/api/academics/sections/*/students**', (r) =>
    r.fulfill({ json: { sectionId: ACADEMICS_SECTION_ID, students: STUDENTS, total: STUDENTS.length } }),
  )
  await page.route('**/api/academics/section-attendance?**', (r) => r.fulfill({ json: { items: [], hasMore: false } }))
  await page.route('**/api/academics/attendance/policy**', (r) => r.fulfill({ json: { effectiveMode: 'daily_presence' } }))
  await page.route('**/api/academics/attendance/presence-locks**', (r) =>
    r.fulfill({
      json: { locks: (locked ? STUDENTS : []).map((s) => ({ studentId: s.studentId, status: 'present', lockedBySectionId: 'other', lockedBySectionName: 'Grade 7 B' })) },
    }),
  )
  await page.route('**/api/schools/*/calendar-dates/**', (r) => r.fulfill({ json: { isInstructionalDay: true, calendarEvents: [] } }))

  await page.goto(`/academics/classrooms/${ACADEMICS_SECTION_ID}?tab=progress&mode=attendance`)
}

for (const width of WIDTHS) {
  test(`names stay whole beside another class's mark at ${width}px`, async ({ page }) => {
    await openRoll(page, width, true)
    await expect(page.getByText(/Also in another class|present in Grade 7 B/).first()).toBeVisible()
    for (const name of NAMES) {
      const cut = await page.getByRole('main').getByText(name, { exact: true }).first().evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(cut, name).toBeLessThanOrEqual(1)
    }
  })
}

for (const width of WIDTHS) {
  test(`choosing Absent moves no row at ${width}px`, async ({ page }) => {
    await openRoll(page, width, false)
    const main = page.getByRole('main')
    await expect(main.getByText(NAMES[0]!, { exact: true }).first()).toBeVisible()
    // Where each name sits on screen: the next tap must find the same child.
    const tops = async () => {
      const out: number[] = []
      for (const name of NAMES.slice(0, 4)) out.push(Math.round((await main.getByText(name, { exact: true }).first().boundingBox())!.y))
      return out
    }
    const before = await tops()
    await main.getByRole('radio', { name: /^Absent/ }).nth(1).click()
    await expect(page.getByText(/1 absent/).first()).toBeVisible()
    await page.screenshot({ path: `/tmp/roll-absent-${width}.png` })
    expect(await tops()).toEqual(before)
  })
}

test('once saved on a phone, the way out reads as back, not Cancel', async ({ page }) => {
  let saved: Array<{ studentId: string; status: string }> = []
  await openRoll(page, 375, false)
  await page.route('**/api/academics/section-attendance/bulk**', async (route) => {
    saved = (route.request().postDataJSON() as { records: typeof saved }).records
    await route.fulfill({ json: { successCount: saved.length, errorCount: 0, errors: [] } })
  })
  await page.route('**/api/academics/section-attendance?**', (r) => r.fulfill({ json: { items: saved, hasMore: false } }))
  await expect(page.getByRole('button', { name: /^Cancel/ })).toBeVisible()
  await page.getByRole('button', { name: 'Save 24 marks' }).first().click()
  // The status card, not the passing notice: both say "saved", and both can be on screen at once.
  await expect(page.getByText(/^Saved at /)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Cancel/ })).toHaveCount(0)
})
