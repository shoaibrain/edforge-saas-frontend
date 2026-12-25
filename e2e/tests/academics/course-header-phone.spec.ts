// On a phone, a course's name keeps a readable width: the buttons go below it.
import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

test('the course name has room beside no buttons', async ({ page }) => {
  await mockAcademicsApi(page)
  await page.route('**/api/academics/courses/course-x*', (r) =>
    r.fulfill({ json: { courseId: 'course-x', schoolId: 's', courseCode: 'MAT-009', courseName: 'Compulsory Mathematics', courseType: 'core', subjectArea: 'mathematics', gradeLevels: ['9'], credits: 4, isActive: true } }),
  )
  await page.goto('/academics/curriculum/course-x')
  const name = page.getByRole('heading', { level: 1, name: 'Compulsory Mathematics' })
  await expect(name).toBeVisible()
  expect((await name.boundingBox())!.width).toBeGreaterThanOrEqual(240)
  const edit = page.getByRole('button', { name: 'Edit course' })
  expect((await edit.boundingBox())!.y).toBeGreaterThan((await name.boundingBox())!.y)
})
