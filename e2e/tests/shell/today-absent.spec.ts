// From Today's attendance figure to a guardian's number, on the US sample school.
import { test, expect } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'

test.use({ role: 'PrincipalTeacher' })

test('the principal reaches an absent student’s guardian from Today @phone', async ({ page }) => {
  await mockSampleSchool(page, { persona: 'principal' })
  await page.goto('/home')
  await page.getByRole('main').getByRole('link', { name: /students are in$/ }).click()
  await expect(page).toHaveURL(/\/academics\/students\?.*show=today/)
  const call = page.getByRole('main').getByRole('link', { name: /^Call / })
  // As many as Today's absent figure.
  await expect(call).toHaveCount(24)
  await expect(call.first()).toHaveAttribute('href', /^tel:\+?\d{7,}$/)
  await expect(page.getByRole('main').getByText('No word from home').first()).toBeVisible()
})
