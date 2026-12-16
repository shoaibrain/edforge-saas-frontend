// Replace a teacher across classrooms (Classrooms tab) and change a student's
// section (student profile, Enrollment tab). The API is mocked; the specs
// assert the exact writes the UI sends. Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

const { schoolId: SCHOOL_ID, academicYearId: AY_ID } = E2E_TENANT
const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

const room = (id: string, courseId: string, courseName: string, sectionNumber: string, extra: Record<string, unknown> = {}) => ({
  sectionId: id,
  id,
  tenantId: 'tenant',
  schoolId: SCHOOL_ID,
  academicYearId: AY_ID,
  courseId,
  courseName,
  sectionNumber,
  sectionName: `${courseName} 2${sectionNumber}`,
  gradeLevel: '2',
  primaryTeacherId: 'teacher-1',
  primaryTeacherName: 'Mina Karki',
  coTeacherIds: [],
  staff: [{ staffId: 'teacher-1', classroomPosition: 'TeacherOfRecord' }],
  currentEnrollment: 5,
  maxEnrollment: 30,
  isActive: true,
  version: 3,
  meetings: [],
  ...extra,
})

const ENG_A = '00000000-0000-4000-8000-0000000000a1'
const ENG_B = '00000000-0000-4000-8000-0000000000b1'
const MATH_A = '00000000-0000-4000-8000-0000000000a2'
const MATH_B = '00000000-0000-4000-8000-0000000000b2'
const SECTIONS = [
  room(ENG_A, 'c-eng', 'English', 'A'),
  room(ENG_B, 'c-eng', 'English', 'B', { primaryTeacherId: 'teacher-2', primaryTeacherName: 'Raju Thapa', staff: [{ staffId: 'teacher-2', classroomPosition: 'TeacherOfRecord' }] }),
  room(MATH_A, 'c-math', 'Maths', 'A'),
  room(MATH_B, 'c-math', 'Maths', 'B', { primaryTeacherId: 'teacher-2', primaryTeacherName: 'Raju Thapa', staff: [{ staffId: 'teacher-2', classroomPosition: 'TeacherOfRecord' }] }),
]
const STAFF = [
  { staffId: 'teacher-1', firstName: 'Mina', lastSurname: 'Karki', employmentStatus: 'active' },
  { staffId: 'teacher-2', firstName: 'Raju', lastSurname: 'Thapa', employmentStatus: 'active' },
]

test.describe('Replace a teacher and change a section', () => {
  test('replacing a teacher sends one dated staff update per classroom @smoke', async ({ page }) => {
    await mockAcademicsApi(page, { sections: SECTIONS })
    await page.route('**/api/schools/*/staff**', (r) => r.fulfill(json({ items: STAFF, total: STAFF.length })))
    await page.route('**/api/academics/sections/check', (r) => r.fulfill(json({ errors: [], warnings: [] })))
    const patches: Array<{ id: string; body: Record<string, unknown> }> = []
    await page.route('**/api/academics/sections/*', (r) => {
      if (r.request().method() !== 'PATCH') return r.fallback()
      const id = new URL(r.request().url()).pathname.split('/').pop() as string
      patches.push({ id, body: r.request().postDataJSON() })
      return r.fulfill(json(SECTIONS.find((s) => s.sectionId === id)))
    })

    await page.goto('/academics/classrooms')
    await page.getByRole('button', { name: 'Replace a teacher' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Teacher who is leaving').click()
    await page.getByRole('option', { name: 'Mina Karki' }).click()
    await dialog.getByLabel('New teacher').click()
    await page.getByRole('option', { name: 'Raju Thapa' }).click()
    await expect(dialog.getByText('Classrooms to change: 2')).toBeVisible()
    await dialog.getByRole('button', { name: 'Replace teacher' }).click()

    await expect.poll(() => patches.length).toBe(2)
    expect(patches.map((p) => p.id).sort()).toEqual([ENG_A, MATH_A].sort())
    for (const p of patches) {
      expect(p.body).toMatchObject({
        primaryTeacherId: 'teacher-2',
        staff: [{ staffId: 'teacher-2', classroomPosition: 'TeacherOfRecord' }],
        expectedVersion: 3,
      })
      expect(p.body.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  test('changing a student section moves each classroom to its sibling @smoke', async ({ page }) => {
    const studentId = '11111111-1111-4111-8111-111111111111'
    await mockAcademicsApi(page, { sections: SECTIONS })
    const profile = {
      studentId, schoolId: SCHOOL_ID, tenantId: 'tenant', firstName: 'Aarav', lastName: 'Sharma', fullName: 'Aarav Sharma',
      dateOfBirth: '2015-01-01', gender: 'male', currentGradeLevel: '2', studentNumber: '007', status: 'active',
      createdAt: '2026-04-14', updatedAt: '2026-04-14', guardians: [],
      classrooms: [{ classroomId: ENG_A, name: 'English 2A' }, { classroomId: MATH_A, name: 'Maths 2A' }],
      currentEnrollment: { enrollmentId: 'en-1', academicYearId: AY_ID, enrollmentDate: '2026-04-14', gradeLevel: '2', status: 'enrolled' },
    }
    await page.route(`**/api/academics/students/${studentId}/profile**`, (r) => r.fulfill(json(profile)))
    await page.route(`**/api/academics/students/${studentId}?**`, (r) => r.fulfill(json(profile)))
    await page.route(`**/api/academics/students/${studentId}/family**`, (r) => r.fulfill(json({ family: null, siblings: [] })))
    await page.route(`**/api/academics/students/${studentId}/sections**`, (r) =>
      r.fulfill(json([ENG_A, MATH_A].map((sectionId) => ({ studentId, sectionId, enrolledAt: '2026-04-14' })))))
    const moves: Array<{ from: string; body: Record<string, unknown> }> = []
    await page.route(`**/api/academics/sections/*/students/${studentId}/move**`, (r) => {
      const from = new URL(r.request().url()).pathname.split('/')[4]
      moves.push({ from, body: r.request().postDataJSON() })
      return r.fulfill(json({ studentId, fromSectionId: from, toSectionId: r.request().postDataJSON().toSectionId, effectiveDate: '2026-12-16' }))
    })

    await page.goto(`/academics/students/${studentId}?tab=enrollment`)
    await page.getByRole('button', { name: 'Change section' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Now in section A')).toBeVisible()
    await dialog.getByLabel('Move to section').click()
    await page.getByRole('option', { name: 'B', exact: true }).click()
    await expect(dialog.getByText(/English: English 2A → English 2B/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Change section' }).click()

    await expect.poll(() => moves.length).toBe(2)
    expect(moves.map((m) => [m.from, m.body.toSectionId]).sort()).toEqual([[ENG_A, ENG_B], [MATH_A, MATH_B]].sort())
  })

  test('replace a teacher opens on a phone held upright @smoke @phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await mockAcademicsApi(page, { sections: SECTIONS })
    await page.route('**/api/schools/*/staff**', (r) => r.fulfill(json({ items: STAFF, total: STAFF.length })))
    await page.goto('/academics/classrooms')
    await page.getByRole('button', { name: 'Replace a teacher' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Teacher who is leaving')).toBeVisible()
    await dialog.getByLabel('Teacher who is leaving').click()
    await page.getByRole('option', { name: 'Mina Karki' }).click()
    await expect(dialog.getByText('Classrooms to change: 2')).toBeVisible()
  })
})
