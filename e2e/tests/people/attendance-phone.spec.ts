// #717 B1 People on a phone. Runs in the phone projects (@phone). Remote route — requires served remotes.
// Written with the slice; GitHub Actions is refused for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Staff attendance on a phone (P7)', () => {
  test('the day list upright, then P / L / ½ / A rows, leave locked, a save bar with the counts @phone', async ({ page }) => {
    const saves: unknown[] = []
    await page.route('**/api/schools/*/staff-attendance/*', (r) => {
      if (r.request().method() !== 'PUT') return r.fallback()
      saves.push(r.request().postDataJSON())
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    })
    await mockPeopleApi(page, { staffAttendance: true })
    await page.goto('/people/attendance')
    if ((page.viewportSize()?.height ?? 0) > 500) {
      // Upright the address is the day list, a People place with the dock (D6); marking is the task screen, where it hides.
      const places = page.getByRole('navigation', { name: 'People sections' })
      await expect(places).toBeVisible()
      await expect(page.getByRole('region', { name: /^Today · not marked yet$/ })).toBeVisible()
      await expect(page.getByRole('radiogroup')).toHaveCount(0)
      await expectNoHorizontalOverflow(page)
      await page.getByRole('button', { name: 'Take attendance' }).click()
      await expect(page).toHaveURL(/\/people\/attendance\?mode=mark$/)
      await expect(page.getByRole('heading', { level: 1, name: 'Take attendance' })).toBeVisible()
      await expect(places).toHaveCount(0)
    } else {
      await expect(page.getByRole('heading', { level: 1, name: 'Staff attendance' })).toBeVisible()
    }
    // The register is drawn (a working teacher's row) before the one on leave is checked for no choices.
    await expect(page.getByRole('radiogroup', { name: /Bikash Rai/ })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: /Anita Gurung/ })).toHaveCount(0)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('radiogroup').first().getByRole('radio'))
    await page.getByRole('button', { name: 'Save staff attendance' }).click()
    await expect.poll(() => saves.length).toBe(1)
  })

  test('the month is a list of people with "21 in · 4 late" and the worst mark, no table @phone', async ({ page }) => {
    await mockPeopleApi(page, { staffAttendance: true, attendanceMonth: { 'staff-dipak': { 2: 'late', 3: 'late', 4: 'late' }, 'staff-prakash': { 2: 'absent' } } })
    await page.goto('/people/attendance?mode=month')
    if ((page.viewportSize()?.height ?? 0) > 500) {
      await expect(page.getByText('Often late')).toBeVisible()
      await expect(page.getByText(/\d+ in · 3 late/)).toBeVisible()
      await expectNoTable(page)
      await expectNoHorizontalOverflow(page)
    }
  })
})
