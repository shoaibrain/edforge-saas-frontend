// #717 B3: the student record on a phone (E4) and term results (E5). Runs in
// the phone projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

const ID = '11111111-1111-4111-8111-111111111111'
const PROFILE = {
  studentId: ID,
  schoolId: 'school',
  tenantId: 'tenant',
  firstName: 'Aarav',
  lastName: 'Sharma',
  fullName: 'Aarav Sharma',
  dateOfBirth: '2015-01-01',
  gender: 'male',
  currentGradeLevel: '5',
  studentNumber: '007',
  status: 'active',
  createdAt: '2026-04-14',
  updatedAt: '2026-04-14',
  guardians: [{ firstName: 'Ram', lastName: 'Sharma', relationship: 'father', phone: '9800000001', isPrimary: true, hasPortalAccess: false, canPickup: true }],
  classrooms: [{ classroomId: 'c1', name: '5 A English' }],
  currentEnrollment: { enrollmentId: 'en-1', academicYearId: 'ay', enrollmentDate: '2026-04-14', gradeLevel: '5', status: 'enrolled' },
}
const CARD = {
  cardId: 'card-1',
  tenantId: 'tenant',
  schoolId: 'school',
  enrollmentId: 'en-1',
  studentId: ID,
  examId: 'exam-1',
  termId: 'term-1',
  academicYearId: 'ay',
  courseScores: [
    {
      courseId: 'eng',
      examCourseId: 'eng',
      courseName: 'English',
      rawScore: 91,
      maxMarks: 100,
      grade: 'A+',
      gpa: 4,
      isPassing: true,
      components: [
        { code: 'TH', label: 'Theory', fullMarks: 75, passMarks: 27, obtained: 68, pass: true },
        { code: 'PR', label: 'Practical', fullMarks: 25, passMarks: 10, obtained: 23, pass: true },
      ],
    },
  ],
  totalScore: 91,
  totalMaxMarks: 100,
  termGpa: 4,
  overallGrade: 'A+',
  status: 'published',
  publishedAt: '2026-10-19T00:00:00Z',
  isTerminalExam: true,
  version: 1,
  createdAt: '2026-10-19',
  updatedAt: '2026-10-19',
}

async function mockStudent(page: Parameters<typeof mockAcademicsApi>[0]) {
  await mockAcademicsApi(page)
  await page.route(`**/api/academics/students/${ID}/profile**`, (r) => r.fulfill({ json: PROFILE }))
  await page.route(`**/api/academics/students/${ID}?**`, (r) => r.fulfill({ json: PROFILE }))
  await page.route(`**/api/academics/students/${ID}/family**`, (r) => r.fulfill({ json: { family: null, siblings: [] } }))
  await page.route('**/api/academics/result-cards?**', (r) => r.fulfill({ json: { items: [CARD], hasMore: false } }))
  await page.route('**/api/academics/exams/exam-1**', (r) => r.fulfill({ json: { examId: 'exam-1', examName: 'First term', examType: 'terminal' } }))
}

test.describe('The student record on a phone (#717 B3)', () => {
  test('a back, no tab strip, actions and records as rows @phone', async ({ page }) => {
    await mockStudent(page)
    await page.goto(`/academics/students/${ID}`)
    await expect(page.getByRole('heading', { name: 'Aarav Sharma', level: 1 })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Back to Students' })).toBeVisible()
    await expect(page.getByRole('tablist')).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'Contact Ram Sharma' }).getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:9800000001')
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('region', { name: 'Record' }).getByRole('button').first())
  })

  test('term results show theory and practical marks @phone', async ({ page }) => {
    await mockStudent(page)
    await page.goto(`/academics/students/${ID}?tab=results`)
    // An address from before the record's pages still lands on the grades.
    await expect(page.getByRole('heading', { name: 'Grades', level: 1 })).toBeVisible()
    await expect(page.getByText('Theory 68/75 · Practical 23/25')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Print report card' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})
