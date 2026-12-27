// Design: pending/settings/student-photos (admin and principal; default, on).
// Mocked API.

import { test, expect } from '../../fixtures/test'
import type { Page } from '@playwright/test'

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

async function school(page: Page) {
  const state = { on: false, writes: [] as unknown[] }
  await page.route('**/api/schools/*/configuration**', (route) => {
    if (route.request().method() === 'PATCH') {
      const body = route.request().postDataJSON() as { features: { studentSelfPhotoUpload: boolean } }
      state.writes.push(body)
      state.on = body.features.studentSelfPhotoUpload
    }
    return route.fulfill(json({ features: { studentSelfPhotoUpload: state.on } }))
  })
  return state
}

const toggle = (page: Page) => page.getByRole('switch', { name: 'Students 13 to 18 add their own photo' })

test.describe('Student photos setting — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test('switches it on from Settings, and Undo puts it back @phone', async ({ page }) => {
    const state = await school(page)
    await page.goto('/settings?view=student-photos')
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false')
    await page.screenshot({ path: `/tmp/photo-setting-${test.info().project.name}-off.png`, fullPage: true })
    await toggle(page).click()
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByText('Switching it off hides their own photos straight away')).toBeVisible()
    await page.screenshot({ path: `/tmp/photo-setting-${test.info().project.name}-on.png`, fullPage: true })
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(toggle(page)).toHaveAttribute('aria-checked', 'false')
    expect(state.writes).toEqual([{ features: { studentSelfPhotoUpload: true } }, { features: { studentSelfPhotoUpload: false } }])
  })
})

test.describe('Student photos setting — teacher', () => {
  test.use({ role: 'Teacher' })

  test('is told who sets it @phone', async ({ page }) => {
    await school(page)
    await page.goto('/settings?view=student-photos')
    await expect(page.getByText('Student photos are set by the school’s leaders')).toBeVisible()
  })
})
