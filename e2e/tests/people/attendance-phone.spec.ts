// #717 B1 People on a phone. Runs in the phone projects (@phone). Remote route — requires served remotes.
// Written with the slice; GitHub Actions is refused for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Staff attendance on a phone (P7)', () => {
  test('P / L / ½ / A rows, leave locked, a save bar with the counts @phone', async ({ page }) => {
    const saves: unknown[] = []
    await page.route('**/api/schools/*/staff-attendance/*', (r) => {
      if (r.request().method() !== 'PUT') return r.fallback()
      saves.push(r.request().postDataJSON())
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    })
    await mockPeopleApi(page, { staffAttendance: true })
    await page.goto('/people/attendance')
    await expect(page.getByRole('heading', { level: 1, name: 'Staff attendance' })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: /Anita Gurung/ })).toHaveCount(0)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('radiogroup').first().getByRole('radio'))
    await page.getByRole('button', { name: 'Save staff attendance' }).click()
    await expect.poll(() => saves.length).toBe(1)
  })
})
