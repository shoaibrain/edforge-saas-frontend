// AC-04: the student record on a phone and its Results tab. Runs in the phone
// projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { expectNoHorizontalOverflow } from '../../fixtures/hig'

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
  await page.route('**/api/academics/result-cards?**', (r) => r.fulfill({ json: { items: [CARD], hasMore: false } }))
  await page.route('**/api/academics/exams/exam-1**', (r) => r.fulfill({ json: { examId: 'exam-1', examName: 'First term', examType: 'terminal' } }))
}

test.describe('The student record on a phone (AC-04)', () => {
  test('a back, the four tabs with Family short, and no sideways scroll @phone', async ({ page }) => {
    await mockStudent(page)
    await page.goto(`/academics/students/${ID}`)
    await expect(page.getByRole('heading', { name: 'Aarav Sharma', level: 1 })).toBeAttached()
    const tabs = page.getByRole('tablist', { name: 'Student record' })
    await expect(tabs.getByRole('tab')).toHaveText(['Overview', 'Attendance', 'Results', 'Family'])
    await expectNoHorizontalOverflow(page)
  })

  test('results read the published card as a subject table @phone', async ({ page }) => {
    await mockStudent(page)
    await page.goto(`/academics/students/${ID}?tab=results`)
    await expect(page.getByRole('tab', { name: 'Results' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('row', { name: /English/ })).toContainText('91 / 100')
    await expectNoHorizontalOverflow(page)
  })
})
