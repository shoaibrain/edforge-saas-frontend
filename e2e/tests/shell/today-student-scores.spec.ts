// A student's Today shows the latest final marks where the design has Latest
// scores, and keeps the way to every mark and to attendance. Sample school,
// mocked with page.route, never a live tenant.
import { test, expect } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'

test('latest scores are the final marks, with See all to the record', async ({ page }) => {
  await mockSampleSchool(page, { persona: 'student' })
  await page.goto('/home')

  const scores = page.getByRole('region', { name: 'Latest scores' })
  await expect(scores.getByRole('link', { name: /Math.*Fall term · Dec 18.*A−/ })).toBeVisible()
  await expect(scores.getByRole('link', { name: /History.*Fall term · Dec 17.*B\+/ })).toBeVisible()
  await expect(scores.getByRole('link', { name: /See all/ })).toHaveAttribute('href', '/student-portal')
  await expect(page.getByRole('heading', { name: 'Attendance and grades' })).toHaveCount(0)
})
