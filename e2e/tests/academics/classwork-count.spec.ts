// Today's "classrooms have no classwork" line and the list it opens count by one
// rule over one scope (Classes, preset No classwork yet).
// seed: e2e/tests/seed.spec.ts

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { schoolDay } from '../../fixtures/school-day'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const room = (n: number, grade: string, courseName: string, teacher: string) => {
  const sectionId = `3f6c1a2e-8b4d-4c7a-9e21-00000000000${n}`
  return { sectionId, id: sectionId, schoolId: E2E_TENANT.schoolId, sectionName: `Grade ${grade} ${courseName}`, sectionNumber: 'A', gradeLevel: grade, courseId: `course-${n}`, courseName, primaryTeacherId: `t-${n}`, primaryTeacherName: teacher, currentEnrollment: 3, maxEnrollment: 30, isActive: true }
}

// Two classrooms of 9 A have no classwork; 10 A's one has some.
const rooms = [room(1, '9', 'Mathematics', 'Asha Rai'), room(2, '9', 'English', 'Bikash Karki'), room(3, '10', 'Science', 'Chitra Gurung')]
const hasAny = [false, false, true]

test('Today counts the classrooms that the list it opens counts', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await mockAcademicsApi(page, { sections: rooms })
  await page.route('**/api/academics/sections/summary**', (r) =>
    r.fulfill({
      json: {
        schoolId: E2E_TENANT.schoolId,
        date: schoolDay(),
        termId: null,
        items: rooms.map((s, i) => ({ sectionId: s.sectionId, sectionName: s.sectionName, sectionNumber: s.sectionNumber, courseName: s.courseName, studentCount: 3, attendance: { recordedCount: 0, byStatus: {}, state: 'not_started' }, gradebook: null, classwork: { byStatus: null, byType: null, topicsCount: null, lastPublishedAt: null, hasAnyThisTerm: hasAny[i] } })),
      },
    }),
  )

  await page.goto('/home')
  const line = page.getByRole('main').getByRole('link', { name: /classrooms have no classwork this term/ })
  await expect(line).toBeVisible()
  const counted = (await line.textContent())!.match(/(\d+) classrooms/)![1]
  expect(counted).toBe('2')
  await line.click()

  await expect(page).toHaveURL(/\/academics\/classrooms\?.*today=nowork/)
  await expect(page.getByText(`${counted} classrooms have no classwork this term · in 1 class`)).toBeVisible()
  const grid = page.getByRole('grid').first()
  await expect(grid.getByRole('row', { name: /Select Grade 9 / })).toBeVisible()
  await expect(grid.getByRole('row', { name: /Select Grade 10 / })).toHaveCount(0)
  // Both of the counted classrooms are named.
  await expect(grid.getByRole('columnheader', { name: 'Classwork this term' })).toBeVisible()
  await expect(grid.getByText('None in English, Mathematics')).toBeVisible()
})
