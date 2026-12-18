/**
 * A family asks for a child's leave (gap 3, student-leave/ask), against the
 * batch 4-7 contract with the school's acadStudentLeave switch on: the list,
 * the ask sheet on the school calendar, the body the server receives, and the
 * switch-off line. Screenshots go to test-results for the PR.
 */
import { test, expect } from '../../fixtures/test'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

const AARAV = { studentId: 'stu-aarav', firstName: 'Aarav', lastName: 'Sharma', email: '', gradeLevel: '7', schoolId: E2E_TENANT.schoolId, enrollmentStatus: 'active' }

const leave = (over: Record<string, unknown>) => ({
  leaveId: 'lv-1',
  schoolId: E2E_TENANT.schoolId,
  studentId: 'stu-aarav',
  fromDate: '2026-12-08',
  toDate: '2026-12-08',
  days: 1,
  category: 'sick',
  reason: 'Fever since last night.',
  status: 'approved',
  requestedVia: 'guardian',
  requestedBy: 'u-parent',
  requestedAt: '2026-12-07T15:00:00.000Z',
  decidedBy: 'u-teacher',
  decidedAt: '2026-12-08T04:35:00.000Z',
  version: 2,
  ...over,
})

async function mockLeave(page: import('@playwright/test').Page, opts: { on?: boolean; items?: unknown[] } = {}) {
  const posted: unknown[] = []
  await page.route('**/api/tenants/my/settings**', (route) =>
    route.fulfill(
      json({
        regional: { defaultCurrency: 'NPR', defaultTimezone: 'Asia/Kathmandu', defaultCalendarSystem: 'bikram_sambat', defaultLocale: 'ne-NP', defaultNumberFormat: 'south_asian', defaultWeekStartsOn: 'sunday' },
        featureSwitches: { acadStudentLeave: opts.on ?? true },
      }),
    ),
  )
  await page.route('**/api/schools?**', (route) =>
    route.fulfill(json({ items: [{ schoolId: E2E_TENANT.schoolId, tenantId: E2E_TENANT.tenantId, name: E2E_TENANT.schoolName, status: 'active', calendarSystem: 'bikram_sambat', currentAcademicYearId: E2E_TENANT.academicYearId }], hasMore: false })),
  )
  await page.route('**/api/academics/students?**', (route) => route.fulfill(json({ items: [AARAV] })))
  await page.route(`**/api/schools/${E2E_TENANT.schoolId}/calendar-dates**`, (route) =>
    route.fulfill(json({ items: [{ id: 'cd-1', date: '2026-12-25', eventType: 'holiday', name: 'Christmas', isInstructionalDay: false, isHoliday: true }], total: 1 })),
  )
  await page.route('**/api/academics/students/stu-aarav/leave-requests**', async (route) => {
    if (route.request().method() === 'POST') {
      posted.push(route.request().postDataJSON())
      return route.fulfill(json(leave({ leaveId: 'lv-2', status: 'pending', fromDate: '2026-12-24', toDate: '2026-12-27', category: 'family', decidedBy: undefined, decidedAt: undefined, version: 1 }), 201))
    }
    return route.fulfill(json({ items: opts.items ?? [leave({})] }))
  })
  return posted
}

test.describe('a family asks for a child’s leave', () => {
  test.use({ role: 'Parent' })

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-16T03:00:00Z'))
  })

  test('asks for school days only and sends the contract body', async ({ page }, testInfo) => {
    const posted = await mockLeave(page)
    await page.goto('/parent-portal/leave')
    await expect(page.getByRole('heading', { level: 1, name: 'Aarav’s leave' })).toBeVisible()
    await expect(page.getByText('Away 1 school day this term, on approved leave.')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('leave-list.png'), fullPage: true })

    await page.getByRole('button', { name: 'Ask for leave' }).click()
    const sheet = page.getByRole('dialog', { name: 'Ask for leave' })
    await sheet.getByRole('radio', { name: 'Family' }).click()
    await sheet.getByRole('button', { name: /^Thursday 9 Poush/ }).click()
    await sheet.getByRole('button', { name: /^Sunday 12 Poush/ }).click()
    await sheet.getByLabel('A few words for the class teacher').fill('His cousin’s wedding in Pokhara.')
    await expect(sheet.getByText('2 school days.')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('leave-ask.png'), fullPage: true })
    await sheet.getByRole('button', { name: 'Ask for 2 school days' }).click()
    await expect.poll(() => posted.length).toBe(1)
    expect(posted[0]).toEqual({ category: 'family', fromDate: '2026-12-24', toDate: '2026-12-27', reason: 'His cousin’s wedding in Pokhara.' })
  })

  test('a turned-down leave shows the teacher’s note and asks again', async ({ page }, testInfo) => {
    await mockLeave(page, { items: [leave({ leaveId: 'lv-3', status: 'rejected', fromDate: '2026-12-24', toDate: '2026-12-27', category: 'family', decisionNote: 'Sunday is the Social studies paper. Thursday is fine.' })] })
    await page.goto('/parent-portal/leave')
    await page.getByRole('button', { name: /Family/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Aarav’s leave' })
    await expect(sheet.getByText('“Sunday is the Social studies paper. Thursday is fine.”')).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Ask again' })).toBeInViewport()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath('leave-rejected.png') })
    await expect(sheet.getByRole('button', { name: 'Ask again' })).toBeVisible()
  })

  test('with the switch off, says so and offers nothing', async ({ page }) => {
    await mockLeave(page, { on: false })
    await page.goto('/parent-portal/leave')
    await expect(page.getByText(/doesn’t take leave requests in EdForge/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ask for leave' })).toHaveCount(0)
  })
})

test.describe('a family asks for leave on a phone @phone', () => {
  test.use({ role: 'Parent' })

  test('the sheet on a phone', async ({ page }, testInfo) => {
    await page.clock.setFixedTime(new Date('2026-12-16T03:00:00Z'))
    await mockLeave(page)
    await page.goto('/parent-portal/leave')
    await expect(page.getByText('Away 1 school day this term, on approved leave.')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('leave-list-phone.png') })
    await page.getByRole('button', { name: 'Ask for leave' }).click()
    const sheet = page.getByRole('dialog', { name: 'Ask for leave' })
    await sheet.getByRole('radio', { name: 'Family' }).click()
    await sheet.getByRole('button', { name: /^Thursday 9 Poush/ }).click()
    await sheet.getByRole('button', { name: /^Sunday 12 Poush/ }).click()
    await page.screenshot({ path: testInfo.outputPath('leave-ask-phone.png') })
  })
})

test.describe('in Nepali', () => {
  test.use({ role: 'Parent', language: 'ne' })

  test('the ask sheet speaks Nepali', async ({ page }, testInfo) => {
    await page.clock.setFixedTime(new Date('2026-12-16T03:00:00Z'))
    await mockLeave(page)
    await page.goto('/parent-portal/leave')
    await page.getByRole('button', { name: 'बिदा माग्नुहोस्' }).click()
    const sheet = page.getByRole('dialog', { name: 'बिदा माग्नुहोस्' })
    await sheet.getByRole('radio', { name: 'पारिवारिक' }).click()
    await expect(sheet.getByText('कस्तो बिदा')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('leave-ask-ne.png') })
  })
})
