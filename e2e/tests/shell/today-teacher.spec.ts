// spec: Academics setup SET-B10 / SET-C2 (#990)
// seed: e2e/tests/seed.spec.ts
//
// A teacher's Today at /home: the day from the dated timetable (@smoke), and
// "Cover unavailable" when the server says the leave read failed — never the
// room as if nobody covers. Mocked with page.route, never a live tenant.
// Written, not run (GitHub Actions is refused).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'
import { schoolDay } from '../../fixtures/school-day'

const SCHOOL = E2E_TENANT.schoolId
const TODAY = schoolDay()
const WEEKDAY = new Date(`${TODAY}T00:00:00Z`).getUTCDay()

const SECTION = {
  sectionId: 's-6a',
  sectionName: 'Class 6 A',
  sectionNumber: 'A',
  courseName: 'English',
  courseCode: 'ENG-6',
  currentEnrollment: 28,
  maxEnrollment: 32,
  locationRoomNumber: '8',
  roomNumber: '8',
  isActive: true,
  keepsDailyRegister: true,
  meetings: [{ dayOfWeek: WEEKDAY, classPeriodId: 'p1' }],
}

const TIMETABLE = {
  date: TODAY,
  schoolId: SCHOOL,
  isSchoolDay: true,
  bell: { bellScheduleId: 'bell-day', name: 'Day shift', dayType: 'regular', source: 'effective_default' },
  periods: [
    {
      order: 1,
      classPeriodId: 'p1',
      periodName: 'Period 1',
      startTime: '10:00',
      endTime: '10:45',
      sectionId: 's-6a',
      sectionName: 'Class 6 A',
      courseName: 'English',
      room: 'Lab 4',
      staff: [{ role: 'primary', staffId: 't-1', name: 'Asha Karki' }],
      cover: null,
      attendanceTaken: null,
    },
  ],
  coverUnavailable: true,
}

async function mockTeacherDay(page: Page) {
  await page.route('**/api/academics/sections?**', (route) => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('view') === 'timetable') return route.fulfill({ json: TIMETABLE })
    return route.fulfill({ json: { items: [SECTION], hasMore: false } })
  })
  await page.route('**/api/schools/*/academic-years/current', (route) =>
    route.fulfill({ json: { yearId: 'year-2083', name: '2083', status: 'active', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' } }),
  )
  await page.route('**/api/schools/*/class-periods**', (route) => route.fulfill({ json: { items: [], hasMore: false } }))
}

test.describe("a teacher's Today — SET-B10", () => {
  test.use({ role: 'Teacher' })

  test('teacher day renders the dated timetable and names an unreadable cover list @smoke', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    // Before Period 1, so the class is the next one.
    await page.clock.setFixedTime(new Date(`${TODAY}T03:00:00Z`))
    await mockTeacherDay(page)
    await page.goto('/home')
    const day = page.getByRole('region', { name: 'Your day' })
    await expect(day).toBeVisible()
    await expect(day).toContainText('Class 6 A, English')
    await expect(day).toContainText('10:00')
    await expect(day).toContainText('Cover unavailable')
    await expect(page.getByRole('main')).not.toContainText('Lab 4')
  })
})
