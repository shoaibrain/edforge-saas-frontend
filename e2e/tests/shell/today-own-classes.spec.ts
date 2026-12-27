// A principal who also teaches sees their own classes on the hours of Today, on the US sample school.
import { test, expect } from '../../fixtures/test'
import { mockSampleSchool } from '../../fixtures/sample-school'
import { classByKey, staffNamed } from '../../../test-utils/fixtures/sample-school'
import { periodsOn } from '../../../test-utils/fixtures/sample-school/day'

test.use({ role: 'PrincipalTeacher' })

test('a principal who teaches takes attendance from their own class on Today @phone', async ({ page }) => {
  await mockSampleSchool(page, { persona: 'principal' })
  const me = staffNamed('Richard Brennan')
  const nineB = classByKey('9B')
  await page.route(/\/api\/users\/(?!me)[^/?]+$/, (r) => r.fulfill({ json: { userId: 'u', staffId: me.id, firstName: me.firstName, lastName: me.lastSurname } }))
  // 9 B's homeroom period is theirs; it ended without attendance.
  const periods = periodsOn('2027-02-10').map((p) =>
    p.sectionName === nineB.name && p.order === 1 ? { ...p, sectionId: nineB.id, courseName: null, staff: [{ staffId: me.id, role: 'primary' as const }] } : p,
  )
  await page.route(/\/api\/academics\/sections\?(?=.*view=timetable)(?=.*scope=school)/, (r) => r.fulfill({ json: { date: '2027-02-10', schoolId: 's', periods, bell: null, isSchoolDay: true } }))
  await page.goto('/home')
  const main = page.getByRole('main')
  await expect(main.getByText(`Your class: ${nineB.name}`, { exact: true })).toBeVisible()
  // It is theirs to take, so the other card no longer chases it.
  await expect(main.getByText('Grade 7 A didn’t take attendance')).toBeVisible()
  await main.getByRole('link', { name: 'Take attendance' }).click()
  await expect(page).toHaveURL(/\/academics\/classrooms\/[^/]+\/attendance/)
})
