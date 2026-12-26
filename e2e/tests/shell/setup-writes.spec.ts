// spec: Academics setup SET-B6/B7/B8 / SET-C2 (#990)
// seed: e2e/tests/seed.spec.ts
//
// Captured writes for the setup area, mocked with page.route:
// - a new shift writes its class periods, then one bell naming them;
// - a bell pinned on a date range is one POST /calendar-dates/bulk-update;
// - deleting a holiday block is one DELETE /calendar-blocks/:id after the
//   tier-2 confirm.
// Written, not run (GitHub Actions is refused).

import type { Locator, Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'
import { schoolDay } from '../../fixtures/school-day'

const SCHOOL = E2E_TENANT.schoolId
const TODAY = schoolDay()

async function pickBs(page: Page, sheet: Locator, field: string, month: string, day: string) {
  await sheet.getByRole('button', { name: new RegExp(`^${field}\\b`) }).click()
  const picker = page.getByRole('dialog', { name: /Bikram Sambat calendar/ })
  await picker.getByRole('combobox', { name: 'Year' }).selectOption('2083')
  await picker.getByRole('combobox', { name: 'Month' }).selectOption({ label: month })
  await picker.getByRole('button', { name: day, exact: true }).click()
}

const period = (order: number, startTime: string, endTime: string, name = `Period ${order}`) => ({
  classPeriodId: null,
  name,
  startTime,
  endTime,
  periodType: 'instructional',
  isAcademic: true,
  order,
})

const bell = (over: Record<string, unknown>) => ({
  bellScheduleId: 'bell-exam',
  schoolId: SCHOOL,
  tenantId: 'e2e',
  bellScheduleName: 'Exam day',
  dayType: 'exam_day',
  effectiveDate: '2026-01-01',
  isActive: true,
  isDefault: false,
  startTime: '10:00',
  endTime: '12:00',
  gradeLevels: [],
  periodCount: 2,
  instructionalPeriodCount: 2,
  classPeriods: [],
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...over,
})

const PROFILE = {
  date: TODAY,
  classification: 'regular',
  isInstructionalDay: true,
  dayOfWeek: 'Tuesday',
  reason: 'regular',
  bell: { bellScheduleId: 'bell-day', name: 'Day shift', dayType: 'regular', source: 'effective_default', periods: [period(1, '10:00', '10:45'), period(2, '10:45', '11:30')] },
  gradeBells: [],
}

async function mockSchool(page: Page) {
  await page.route(`**/api/schools/${SCHOOL}`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { schoolId: SCHOOL, schoolName: 'E2E School', enabledGradeLevels: ['1', '2', '9'], gradeLevelLabels: {} } })
      : route.fallback(),
  )
  await page.route('**/api/schools/*/academic-years/current', (route) =>
    route.fulfill({ json: { yearId: 'year-2083', name: '2083', status: 'active', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' } }),
  )
  await page.route('**/api/schools/*/shift-profile**', (route) => route.fulfill({ json: PROFILE }))
  await page.route('**/api/schools/*/class-periods**', (route) => route.fulfill({ json: { items: [], hasMore: false } }))
  await page.route('**/api/schools/*/calendar-dates**', (route) => route.fulfill({ json: { items: [], hasMore: false } }))
  await page.route('**/api/academics/sections/summary**', (route) =>
    route.fulfill({ json: { items: [{ sectionId: 's-1a', courseId: 'c-1', studentCount: 20 }] } }),
  )
  await page.route('**/api/academics/courses**', (route) =>
    route.fulfill({ json: { items: [{ courseId: 'c-1', gradeLevels: ['1', '2'] }, { courseId: 'c-9', gradeLevels: ['9'] }], hasMore: false } }),
  )
  await page.route('**/api/academics/sections?**', (route) => route.fulfill({ json: { items: [], hasMore: false } }))
}

test.describe('setup writes — principal', () => {
  test.use({ role: 'Principal' })

  test('a new shift writes its periods, then one bell naming them', async ({ page }) => {
    await mockSchool(page)
    await page.route('**/api/schools/*/bell-schedules', (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: { items: [bell({ dayType: 'regular', bellScheduleName: 'Day shift', isDefault: true })], total: 1, hasMore: false } }) : route.fallback(),
    )
    const periods: Array<{ classPeriodName: string; startTime: string }> = []
    await page.route('**/api/schools/*/class-periods', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      const body = route.request().postDataJSON() as { classPeriodName: string; startTime: string }
      periods.push(body)
      await route.fulfill({ json: { periodId: `new-${periods.length}`, ...body } })
    })
    const bells: Array<Record<string, unknown>> = []
    await page.route('**/api/schools/*/bell-schedules', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      const body = route.request().postDataJSON() as Record<string, unknown>
      bells.push(body)
      await route.fulfill({ json: { bellScheduleId: 'bell-new', ...body } })
    })
    await page.goto('/academics/setup/day?manage=true&shift=new')
    const form = page.getByRole('heading', { level: 1, name: /^New shift/ })
    await expect(form).toBeVisible({ timeout: 30_000 })
    await page.getByRole('textbox', { name: 'Name' }).fill('Early shift')
    await page.getByRole('button', { name: /^Grade 2/ }).click()
    await page.getByLabel('Starts', { exact: true }).fill('07:00')
    await page.getByLabel('Ends', { exact: true }).fill('11:30')
    await page.getByRole('button', { name: '6 × 40 min + break' }).click()
    await page.getByRole('button', { name: 'Add shift' }).click()
    await expect.poll(() => bells).toHaveLength(1)
    expect(bells[0]).toMatchObject({ bellScheduleName: 'Early shift', gradeLevels: ['2'], startTime: '07:00', endTime: '11:30', isDefault: false, effectiveDate: TODAY })
    expect(periods).toHaveLength(6)
    expect((bells[0]!.classPeriods as Array<{ classPeriodId?: string }>).map((p) => p.classPeriodId ?? null)).toHaveLength(7)
  })

  test('pinning a bell on a date range is one bulk-update of the range', async ({ page }) => {
    await mockSchool(page)
    await page.route('**/api/schools/*/bell-schedules', (route) =>
      route.fulfill({ json: { items: [bell({}), bell({ bellScheduleId: 'bell-day', bellScheduleName: 'Day shift', dayType: 'regular', isDefault: true })], total: 2, hasMore: false } }),
    )
    const writes: Array<Record<string, unknown>> = []
    await page.route('**/api/schools/*/calendar-dates/bulk-update', async (route) => {
      writes.push(route.request().postDataJSON() as Record<string, unknown>)
      await route.fulfill({ json: { updated: 3, skipped: 0 } })
    })
    await page.goto('/academics/setup/day?manage=true')
    const special = page.getByRole('region', { name: 'Special days' })
    await special.getByRole('button', { name: 'Use Exam day on dates' }).click()
    const sheet = page.getByRole('dialog', { name: 'Use on dates' })

    // 14 and 16 December 2026.
    await pickBs(page, sheet, 'From', 'Mangsir', '28 Mangsir 2083')
    await pickBs(page, sheet, 'To', 'Poush', '1 Poush 2083')
    await sheet.getByRole('radio', { name: /Exam day/ }).check()
    await sheet.getByRole('button', { name: 'Save' }).click()
    await expect.poll(() => writes).toHaveLength(1)
    expect(writes[0]).toMatchObject({ updates: { bellScheduleId: 'bell-exam' } })
    expect(writes[0]).toMatchObject({ from: '2026-12-14', to: '2026-12-16' })
  })

  test('deleting a holiday block is one DELETE after the tier-2 confirm', async ({ page }) => {
    const blocks = [
      { blockId: 'b-tihar', blockName: 'Tihar', blockDescriptor: 'religious_festival', startDate: '2026-10-20', endDate: '2026-10-22', childEventType: 'holiday' },
    ]
    await page.route(`**/api/schools/${SCHOOL}/academic-years`, (route) =>
      route.fulfill({ json: { items: [{ yearId: 'year-2083', name: '2083', status: 'active', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] } }),
    )
    await page.route('**/api/schools/*/academic-years/*/grading-periods', (route) =>
      route.fulfill({ json: { items: [{ termId: 't-1', name: 'First term', startDate: '2026-04-14', endDate: '2027-04-13', isActive: true }] } }),
    )
    await page.route('**/api/academics/attendance/school-calendar**', (route) => route.fulfill({ json: { days: [], months: [], schoolWeek: [0, 1, 2, 3, 4, 5], instructionalDays: 0 } }))
    await page.route('**/api/schools/*/calendar-dates**', (route) => route.fulfill({ json: { items: [] } }))
    await page.route('**/api/calendar-blocks**', (route) => route.fulfill({ json: { items: blocks, hasMore: false } }))
    await page.route(`**/api/schools/${SCHOOL}/configuration`, (route) => route.fulfill({ json: { schoolDays: [0, 1, 2, 3, 4, 5] } }))
    const deletes: string[] = []
    await page.route('**/api/calendar-blocks/**', async (route) => {
      if (route.request().method() !== 'DELETE') return route.fallback()
      deletes.push(new URL(route.request().url()).pathname)
      await route.fulfill({ json: { deletedChildren: 3 } })
    })
    await page.goto('/academics/setup/year?panel=holidays')
    const list = page.getByRole('region', { name: 'Holidays and breaks' })
    await expect(list.getByRole('button', { name: /^Tihar/ })).toBeVisible({ timeout: 20_000 })
    await list.getByRole('button', { name: /^Tihar/ }).click()
    const panel = page.getByRole('dialog', { name: 'Edit Tihar' })
    await panel.getByRole('button', { name: 'Delete' }).click()
    const alert = page.getByRole('alertdialog', { name: 'Delete Tihar?' })
    await alert.getByRole('button', { name: 'Delete holiday' }).click()
    await expect.poll(() => deletes).toEqual(['/api/calendar-blocks/b-tihar'])
  })
})
