// Closing Take attendance goes back to the classroom it was opened from, so the classroom's own
// Back leaves for the page before it. A closed step must not be waiting behind the classroom.

import { test, expect } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'
import { classByKey } from '../../../test-utils/fixtures/sample-school'

test.use({ role: 'Teacher' })

test('Back on a classroom, after attendance is closed, opens the page before it @phone', async ({ page }, info) => {
  await mockSampleSchool(page, { persona: 'teacher' })
  const classroom = `/academics/classrooms/${classByKey('8B').id}`
  const onAttendance = (url: URL) => /attendance/.test(`${url.pathname}${url.search}`)

  await page.goto('/academics/classrooms')
  await expect(page.locator('main').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  // What a press on the class's row does (navigateApp).
  await page.evaluate((to) => window.dispatchEvent(new CustomEvent('edforge:navigate', { detail: { to }, cancelable: true })), classroom)
  await page.waitForURL((url) => url.pathname === classroom)

  await page.getByRole('button', { name: /^Take attendance/ }).first().click()
  await page.waitForURL(onAttendance)
  await page.locator('[data-task-cancel]:visible').click()
  await page.waitForURL((url) => url.pathname === classroom && !onAttendance(url))

  await expect(page.getByRole('button', { name: /^Take attendance/ }).first()).toBeVisible()
  await page.locator('[data-dock-back]:visible').first().click()
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: info.outputPath('back-on-the-classroom.png') })
  await expect.poll(() => new URL(page.url()).pathname).toBe('/academics/classrooms')
})
