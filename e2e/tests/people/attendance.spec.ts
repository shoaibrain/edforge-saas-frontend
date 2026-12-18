// spec: People › Attendance (staff hajiri)
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// Only while the school has it on: the People overview's In today column links
// to the day list (it is not a sidebar place, S2-16), approved leave proposes
// On leave, and Save sends the whole day in one PUT.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { schoolDay } from '../../fixtures/school-day'

/** The latest open day (Sunday to Friday, as the mock school runs) on or before the school's today, so the run never lands on a closed Saturday. */
function lastOpenDay(): string {
  for (let back = 0; ; back++) {
    const day = schoolDay(-back)
    if (new Date(`${day}T00:00:00Z`).getUTCDay() !== 6) return day
  }
}

test.describe('People › Attendance, turned on', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page, { staffAttendance: true })
  })

  test('marks the day and saves it in one PUT @smoke', async ({ page }) => {
    await page.clock.setFixedTime(new Date(`${lastOpenDay()}T05:15:00Z`))
    const puts: Array<{ url: string; body: { entries: Array<{ staffId: string; status: string }> } }> = []
    await page.route('**/api/schools/*/staff-attendance/*', (r) => {
      if (r.request().method() !== 'PUT') return r.fallback()
      puts.push({ url: new URL(r.request().url()).pathname, body: r.request().postDataJSON() })
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ schoolId: 's', date: 'd', entries: [], markedBy: 'u', markedAt: new Date().toISOString(), version: 1 }) })
    })
    await page.goto('/people')
    await page.getByRole('region', { name: 'The staff room today' }).getByRole('link', { name: /Take attendance/ }).click()
    await expect(page).toHaveURL(/\/people\/attendance$/)
    await page.getByRole('button', { name: 'Take attendance' }).click()
    await expect(page).toHaveURL(/\/people\/attendance\?mode=mark$/)
    const register = page.getByRole('list', { name: 'Staff register' })
    await expect(register.getByRole('radiogroup', { name: "Anita Gurung's attendance" }).getByRole('radio', { name: 'On leave' })).toHaveAttribute('aria-checked', 'true')
    await register.getByRole('radiogroup', { name: "Prakash Adhikari's attendance" }).getByRole('radio', { name: 'Absent' }).click()
    await page.getByRole('button', { name: /^Save / }).click()
    await expect.poll(() => puts.length).toBe(1)
    const entries = puts[0].body.entries
    expect(entries.find((e) => e.staffId === 'staff-prakash')?.status).toBe('absent')
    expect(entries.find((e) => e.staffId === 'staff-anita')?.status).toBe('on_leave')
    expect(entries.find((e) => e.staffId === 'staff-kamala')).toBeUndefined()
  })
})

test.describe('People › Attendance this month (P12)', () => {
  test('reads each person\'s month as a strip, with late and absent in words, from the day list @smoke', async ({ page }) => {
    await mockPeopleApi(page, { staffAttendance: true, attendanceMonth: { 'staff-dipak': { 2: 'late', 3: 'late', 4: 'late' }, 'staff-prakash': { 2: 'absent' }, 'staff-manisha': { 2: 'on_leave' } } })
    await page.goto('/people/attendance')
    await page.getByRole('button', { name: 'This month' }).click()
    await expect(page).toHaveURL(/\/people\/attendance\?mode=month$/)
    await expect(page.getByRole('columnheader', { name: 'Late' })).toBeVisible()
    await expect(page.getByRole('row', { name: /Prakash Adhikari/ }).getByText('1 absent')).toBeVisible()
    await expect(page.getByRole('row', { name: /Dipak Basnet/ }).getByText('3 late')).toBeVisible()
    await expect(page.getByRole('row', { name: /Dipak Basnet/ }).getByRole('img', { name: /Dipak Basnet: .* 3 late/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Late 3 or more\s*1$/ })).toBeVisible()
    await page.getByRole('button', { name: /^Absent\s*1$/ }).click()
    await expect(page).toHaveURL(/show=absent/)
    await expect(page.getByRole('row', { name: /Dipak Basnet/ })).toHaveCount(0)
    await page.getByRole('button', { name: 'Mark today' }).first().click()
    await expect(page).toHaveURL(/mode=mark/)
  })

  test('says nothing was marked yet when no day is saved this month', async ({ page }) => {
    await mockPeopleApi(page, { staffAttendance: true })
    await page.goto('/people/attendance?mode=month')
    await expect(page.getByRole('heading', { name: 'Nothing marked yet this month' })).toBeVisible()
  })
})

test.describe('People › Attendance, turned off', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page)
  })

  test('says it is off and keeps it out of the sidebar', async ({ page }) => {
    await page.goto('/people/attendance')
    await expect(page.getByRole('heading', { name: 'Staff attendance is off' })).toBeVisible()
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true }).getByRole('link', { name: 'Attendance', exact: true })).toHaveCount(0)
  })

  test('the month says it is off too', async ({ page }) => {
    await page.goto('/people/attendance?mode=month')
    await expect(page.getByRole('heading', { name: 'Staff attendance is off' })).toBeVisible()
  })
})
