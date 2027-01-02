// Wave M1 (#717 spec §5.1): a class teacher takes the roll on a phone with
// one thumb. Runs in the phone-portrait and phone-landscape projects (@phone).
// Remote route — requires served remotes (see overview.spec.ts header).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi, switchToOldAttendanceList, ACADEMICS_ROSTER, ACADEMICS_SECTION_ID } from '../../fixtures/academics'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

const SECTION_ID = ACADEMICS_SECTION_ID
const URL = `/academics/classrooms/${SECTION_ID}?tab=progress&mode=attendance`

async function mockRollCall(page: Page, locks: unknown[] = []): Promise<{ bulkSaves: Array<{ records: Array<{ studentId: string; status: string; excuseReason?: string }> }> }> {
  const captured = { bulkSaves: [] as Array<{ records: Array<{ studentId: string; status: string; excuseReason?: string }> }> }
  const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route('**/api/academics/section-attendance/bulk**', async (route) => {
    captured.bulkSaves.push(route.request().postDataJSON())
    await route.fulfill(json({ success: true, totalProcessed: ACADEMICS_ROSTER.length, recordsCreated: ACADEMICS_ROSTER.length, recordsUpdated: 0, errors: [] }))
  })
  await page.route('**/api/academics/sections/*/students**', (r) =>
    r.fulfill(json({ sectionId: SECTION_ID, students: ACADEMICS_ROSTER.map((s, i) => ({ studentId: s.studentId, studentName: s.fullName, studentNumber: s.studentNumber, rollNumber: String(i + 1) })) })),
  )
  await page.route('**/api/academics/section-attendance?**', (r) => r.fulfill(json({ items: [], hasMore: false })))
  // Another classroom can only hold a student's day under daily presence; the roll reads locks in that mode alone (useRollCall).
  await page.route('**/api/academics/attendance/policy**', (r) => r.fulfill(json({ effectiveMode: locks.length ? 'daily_presence' : 'per_section_granular' })))
  await page.route('**/api/academics/attendance/presence-locks**', (r) => r.fulfill(json({ locks })))
  await page.route('**/api/schools/*/calendar-dates/**', (r) => r.fulfill(json({ isInstructionalDay: true, calendarEvents: [] })))
  return captured
}

/** As mockRollCall, and what was saved reads back, as the server's marks do. */
async function mockSavedRoll(page: Page) {
  const captured = await mockRollCall(page)
  await page.route('**/api/academics/section-attendance?**', (r) => {
    const marks = new Map(captured.bulkSaves.flatMap((save) => save.records.map((x) => [x.studentId, { ...x, sectionId: SECTION_ID, version: captured.bulkSaves.length }])))
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [...marks.values()], hasMore: false }) })
  })
  return captured
}

test.describe('Take attendance on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page)
  })

  test('absent and late, one bulk save, then the reason on the saved page @phone', async ({ page }) => {
    const captured = await mockSavedRoll(page)
    await page.goto(URL)

    await expect(page.getByText('Everyone starts here. Tap whoever is missing.')).toBeVisible()
    await page.getByRole('button', { name: 'Bhavna Poudel, here' }).click()
    await page.getByRole('button', { name: 'Chandra Thapa, here' }).press('l')
    await expect(page.getByText('1 here · 1 absent · 1 late')).toBeVisible()
    await page.getByRole('button', { name: 'Save attendance' }).first().click()

    await expect.poll(() => captured.bulkSaves.length).toBe(1)
    expect(captured.bulkSaves[0].records.map((r) => [r.studentId, r.status])).toEqual([
      ['stu-aarav', 'present'],
      ['stu-bhavna', 'absent'],
      ['stu-chandra', 'late'],
    ])

    await page.getByRole('button', { name: 'Add reason', description: /Bhavna/ }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('radio', { name: 'Sick' }).click()
    await sheet.getByRole('button', { name: 'Save reason' }).click()
    await expect.poll(() => captured.bulkSaves.length).toBe(2)
    expect(captured.bulkSaves[1].records).toEqual([expect.objectContaining({ studentId: 'stu-bhavna', status: 'excused', excuseReason: 'sick' })])
  })

  test('meets the phone rules: no table, no sideways scroll, 16px fields, 44px bar @phone', async ({ page }) => {
    await mockRollCall(page)
    await page.goto(URL)
    await expect(page.getByRole('button', { name: 'Aarav Sharma, here' })).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectFieldFontSize(page)
    await expectTapTargets(page.getByRole('button', { name: 'Save attendance' }).first())
  })

  test('old list: three exceptions, one reasons sheet, one bulk save @phone', async ({ page }) => {
    await switchToOldAttendanceList(page)
    const captured = await mockRollCall(page)
    await page.goto(URL)

    const row = (name: string) => page.getByRole('radiogroup', { name: `Attendance for ${name}` })
    await expect(row('Aarav Sharma').getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByText('Everyone starts present.')).toBeVisible()

    await row('Bhavna Poudel').getByRole('radio', { name: 'Absent' }).click()
    await row('Chandra Thapa').getByRole('radio', { name: 'Late' }).click()
    await expect(page.getByText('1 present · 1 absent · 1 late')).toBeVisible()

    await page.getByRole('button', { name: 'Save 3 marks' }).first().click()
    const sheet = page.getByRole('dialog', { name: 'Reason for absence' })
    await expect(sheet).toBeVisible()
    await sheet.getByRole('radiogroup', { name: 'Reason for Bhavna Poudel' }).getByRole('radio', { name: 'Medical' }).click()
    await sheet.getByRole('button', { name: 'Save 3 marks' }).click()

    await expect.poll(() => captured.bulkSaves.length).toBe(1)
    const records = captured.bulkSaves[0].records
    expect(records).toHaveLength(3)
    expect(records.find((r) => r.studentId === 'stu-bhavna')).toMatchObject({ status: 'absent', excuseReason: 'medical' })
    expect(records.find((r) => r.studentId === 'stu-chandra')).toMatchObject({ status: 'late' })
  })

  // The day sheet holds a history entry; closing it must not step back over the new day's address.
  test('old list: yesterday chosen from the day sheet stays chosen @phone', async ({ page }) => {
    await switchToOldAttendanceList(page)
    await mockRollCall(page)
    await page.goto(URL)
    await expect(page.getByRole('radiogroup', { name: 'Attendance for Aarav Sharma' })).toBeVisible()
    await page.getByRole('button', { name: /change the day/i }).click()
    await page.getByRole('dialog').getByRole('button', { name: /Yesterday/ }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.waitForTimeout(500)
    await expect(page).toHaveURL(/date=\d{4}-\d{2}-\d{2}/)
  })

  test('old list: meets the phone rules: no table, no sideways scroll, 16px fields, 44px bar @phone', async ({ page }) => {
    await switchToOldAttendanceList(page)
    await mockRollCall(page)
    await page.goto(URL)
    await expect(page.getByRole('radiogroup', { name: 'Attendance for Aarav Sharma' })).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectFieldFontSize(page)
    await expectTapTargets(page.getByRole('button', { name: 'Save 3 marks' }).first())
  })

  test('old list: reads in Nepali without sideways scroll @phone', async ({ page }) => {
    await switchToOldAttendanceList(page)
    await page.addInitScript(() => {
      window.localStorage.setItem('edforge-language-choice', 'ne')
      window.localStorage.setItem('edforge-language', 'ne')
    })
    await mockRollCall(page)
    await page.goto(URL)
    const row = page.getByRole('radiogroup', { name: 'Aarav Sharma को हाजिरी' })
    await expect(row.getByRole('radio')).toHaveText(['उ', 'अ', 'ढि'])
    await expect(page.getByRole('button', { name: /हाजिरी सुरक्षित गर्नुहोस्$/ }).first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  // Since edforge#1748 every class records its own mark: the other class's mark is a hint, nothing is held back.
  test('old list: one bar named for the class, and a row marked in another class says where and still takes a mark @phone', async ({ page }) => {
    await switchToOldAttendanceList(page)
    await mockRollCall(page, [{ studentId: 'stu-chandra', lockedBySectionId: 'sec-other', lockedBySectionName: 'Science 9A', status: 'present' }])
    await page.goto(URL)
    await expect(page.getByRole('heading', { level: 1, name: 'Attendance' })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: 'Attendance for Chandra Thapa' })).toBeVisible()
    await expect(page.getByText('present in Science 9A')).toBeVisible()
    await expect(page.getByText('3 present · 0 absent · 0 late', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save 3 marks' }).first()).toBeVisible()
  })
})
