// #717 B1 People on a phone. Runs in the phone projects (@phone). Remote route — requires served remotes.
// Written with the slice; GitHub Actions is refused for billing, so this has not run in CI.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Staff attendance on a phone (P7)', () => {
  test('faces with everyone in, leave named off the roll, a save bar in place of the dock @phone', async ({ page }) => {
    const saves: unknown[] = []
    await page.route('**/api/schools/*/staff-attendance/*', (r) => {
      if (r.request().method() !== 'PUT') return r.fallback()
      saves.push(r.request().postDataJSON())
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ schoolId: 's', date: 'd', entries: [], markedBy: 'u', markedAt: new Date().toISOString(), version: 1 }) })
    })
    // Saturday is the school's closed day, with no roll to take: read Friday instead.
    // Anita's sample leave covers yesterday and today, so the roll is the same.
    const inKathmandu = new Date(Date.now() + 5.75 * 3_600_000)
    if (inKathmandu.getUTCDay() === 6) await page.clock.setFixedTime(new Date(Date.now() - 86_400_000))
    await mockPeopleApi(page, { staffAttendance: true })
    await page.goto('/people/attendance')
    const roll = page.getByRole('list', { name: 'Staff attendance' })
    await expect(roll.getByRole('button', { name: /^Bikash/ })).toBeVisible()
    await expect(roll.getByRole('button', { name: /^Anita/ })).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'People', exact: true })).toHaveCount(0)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(roll.getByRole('button'))
    await page.getByRole('button', { name: 'Save attendance' }).click()
    await expect.poll(() => saves.length).toBe(1)
  })
})
