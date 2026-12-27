// A teacher's two daily jobs, walked from Today: take a class's attendance, then
// add an assessment and enter its scores. Made-up students, mocked API, fixed
// clock (a school day inside the mocked academic year). The session is seeded:
// the sign-in form itself is not exercised here.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { ACADEMICS_SECTION_ID, mockAcademicsApi } from '../../fixtures/academics'

const SCHOOL_DAY = new Date('2026-02-10T04:30:00Z') // 10:15 in Kathmandu, a Tuesday

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

interface Mark { studentId: string; earnedPoints?: number }
interface Assessment { assignmentId: string; assignmentName: string; possiblePoints: number; categoryId: string }
interface MarksWrite { sectionId: string; termId: string; courseId: string; assignment: Assessment; grades: Mark[] }
interface RollWrite { sectionId: string; date: string; records: Array<{ studentId: string; status: string; excuseReason?: string }> }

/** Keeps what was saved, so the gradebook reads back the scores the teacher typed. */
async function mockTeacherWrites(page: Page) {
  const rolls: RollWrite[] = []
  const marks: MarksWrite[] = []
  await page.route('**/api/academics/section-attendance/bulk**', (route) => {
    const body = route.request().postDataJSON() as RollWrite
    rolls.push(body)
    return route.fulfill(json({ success: true, totalProcessed: body.records.length, recordsCreated: body.records.length, recordsUpdated: 0, errors: [] }))
  })
  await page.route('**/api/academics/grades/record/bulk**', (route) => {
    const body = route.request().postDataJSON() as MarksWrite
    marks.push(body)
    return route.fulfill(json({ recorded: body.grades.length, errors: [] }))
  })
  await page.route('**/api/academics/grades/section/*', (route) => {
    const stamp = SCHOOL_DAY.toISOString()
    return route.fulfill(
      json(
        marks.flatMap((write) =>
          write.grades.map((g) => ({
            gradeId: `grade-${g.studentId}`,
            studentId: g.studentId,
            courseId: write.courseId,
            sectionId: write.sectionId,
            termId: write.termId,
            // The server gives a new assessment its id; the gradebook makes one column per id.
            assignments: [{ ...write.assignment, assignmentId: 'asmt-unit-test-1', earnedPoints: g.earnedPoints, gradedAt: stamp }],
            numericGrade: ((g.earnedPoints ?? 0) / write.assignment.possiblePoints) * 100,
            letterGrade: '',
            gpaPoints: 0,
            isFinal: false,
            createdAt: stamp,
            updatedAt: stamp,
          })),
        ),
      ),
    )
  })
  return { rolls, marks }
}

/** Today, then Classes, then the quick look of the one classroom. */
async function openClassFromToday(page: Page) {
  await page.goto('/home')
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
  await page.getByRole('link', { name: /^Classes/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Your classes' })).toBeVisible()
  await page.getByRole('link', { name: /^Your class .*3 students/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Grade 9 Math/ })).toBeVisible()
  return page.getByRole('main')
}

test.describe("A teacher's day", () => {
  test.use({ role: 'Teacher' })

  test.beforeEach(async ({ page }) => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
    await page.clock.setFixedTime(SCHOOL_DAY)
    await mockAcademicsApi(page)
    // A teacher sees only their own classes: the signed-in person's staff record is this class's teacher.
    await page.route(/\/api\/users\/(?!me)[^/?]+$/, (route) => route.fulfill(json({ staffId: 'teacher-1' })))
  })

  test('takes attendance for a class, with one student absent', async ({ page }) => {
    const { rolls } = await mockTeacherWrites(page)
    const main = await openClassFromToday(page)
    await main.getByRole('button', { name: 'Take attendance' }).first().click()

    await expect(page.getByRole('heading', { level: 1, name: 'Grade 9 Math attendance' })).toBeVisible()
    await page.getByRole('radiogroup', { name: 'Attendance for Bhavna Poudel' }).getByRole('radio', { name: 'Absent' }).click()
    await expect(page.getByText('2 present · 1 absent · 0 late')).toBeVisible()
    // An absence is saved only once it has a reason.
    await page.getByRole('button', { name: 'Reason for Bhavna Poudel' }).click()
    await page.getByRole('dialog').getByRole('radio', { name: 'Medical' }).click()
    // Done closes the sheet; a reason from one row never saves the whole class.
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click()
    await page.getByRole('button', { name: 'Save attendance' }).click()

    await expect.poll(() => rolls.length).toBe(1)
    expect(rolls[0].sectionId).toBe(ACADEMICS_SECTION_ID)
    expect(rolls[0].date).toBe('2026-02-10')
    expect(rolls[0].records.map((r) => [r.studentId, r.status])).toEqual([
      ['stu-aarav', 'present'],
      ['stu-bhavna', 'absent'],
      ['stu-chandra', 'present'],
    ])
    expect(rolls[0].records[1].excuseReason).toBe('medical')
    await expect(page.getByRole('status').filter({ hasText: /saved/i }).first()).toBeVisible()
  })

  test('adds an assessment, enters scores and reads them back', async ({ page }) => {
    const { marks } = await mockTeacherWrites(page)
    const main = await openClassFromToday(page)
    await main.getByRole('button', { name: 'Enter marks' }).first().click()
    // With no assessment yet, the marks step opens on a new one.
    await page.getByRole('textbox', { name: /^Name/ }).fill('Unit test 1')
    await page.getByRole('textbox', { name: /^Out of/ }).fill('20')
    for (const [student, score] of [['Aarav Sharma', '18'], ['Bhavna Poudel', '15'], ['Chandra Thapa', '12']]) {
      await page.getByRole('textbox', { name: new RegExp(`${student}.*Unit test 1`) }).fill(score)
    }
    await page.getByRole('button', { name: 'Save marks' }).click()

    await expect(page.getByText('Saved 3 marks for Unit test 1')).toBeVisible()
    expect(marks).toHaveLength(1)
    expect(marks[0].assignment.possiblePoints).toBe(20)
    expect(marks[0].grades.map((g) => [g.studentId, g.earnedPoints])).toEqual([
      ['stu-aarav', 18],
      ['stu-bhavna', 15],
      ['stu-chandra', 12],
    ])

    // Back on the class's Progress tab, the marks table shows what was saved.
    await page.getByRole('button', { name: 'Done' }).click()
    const table = page.getByRole('table', { name: 'Marks for each student and assessment this term' })
    for (const [student, score] of [['Aarav Sharma', '18'], ['Bhavna Poudel', '15'], ['Chandra Thapa', '12']]) {
      await expect(table.getByRole('cell', { name: `${student}, Unit test 1: ${score} / 20` })).toBeVisible()
    }
  })
})
