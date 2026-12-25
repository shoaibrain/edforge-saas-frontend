// spec: specs/academics/students.md
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockAcademicsApi, ACADEMICS_ROSTER } from '../../fixtures/academics'

test.describe('Academics students', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page)
  })

  test('students list renders the seeded roster @smoke', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/academics/students')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await expect(page.getByText(/could not be loaded|module error|try again/i)).toHaveCount(0)
    // Seeded student surfaces somewhere in the page (table row).
    await expect(page.getByText('Aarav Sharma').first()).toBeVisible()
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })
  test('the roster is read whole, 500 a read, once (S8-02)', async ({ page }) => {
    const roster = Array.from({ length: 60 }, (_, i) => {
      const n = String(i + 1).padStart(3, '0')
      const id = `00000000-0000-4000-8000-000000000${n}`
      return { id, studentId: id, firstName: `Student${n}`, lastName: 'Test', fullName: `Student${n} Test`, gradeLevel: '9', currentGradeLevel: '9', status: 'active', studentNumber: n }
    })
    await mockAcademicsApi(page, { students: roster })
    const limits: string[] = []
    page.on('request', (req) => {
      const url = new URL(req.url())
      if (url.pathname.endsWith('/academics/students')) limits.push(url.searchParams.get('limit') ?? '')
    })
    await page.goto('/academics/students')
    await expect(page.getByRole('checkbox', { name: 'Select all 60 shown' })).toBeVisible()
    await expect(page.getByRole('row', { name: /^Select Student001 Test/ })).toBeVisible()
    expect(limits.filter((l) => l === '500')).toHaveLength(1)
  })

  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 820, height: 1180 },
  ]) {
    test(`the first student row is above the fold at ${viewport.width}×${viewport.height} (S8-02)`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/academics/students')
      const first = page.getByRole('row', { name: /^Select Aarav Sharma/ })
      await expect(first).toBeVisible()
      const box = await first.boundingBox()
      expect(box).not.toBeNull()
      test.info().annotations.push({ type: 'fold', description: `first row bottom ${Math.round(box!.y + box!.height)} of ${viewport.height}` })
      console.log(`fold /academics/students ${viewport.width}x${viewport.height}: first row bottom ${Math.round(box!.y + box!.height)}`)
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height)
    })
  }
})

test.describe('Academics students — empty state', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page, { empty: true })
  })

  test('renders cleanly with no students', async ({ page }) => {
    await page.goto('/academics/students')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await expect(page.getByText(/could not be loaded|module error/i)).toHaveCount(0)
    // No roster names present.
    await expect(page.getByText('Aarav Sharma')).toHaveCount(0)
  })
})

test.describe('Academics students — admitting from Today', () => {
  // The session is seeded: the sign-in form itself is not exercised here.
  test('admits a student and finds them in Students', async ({ page }) => {
    test.setTimeout(60_000)
    await page.clock.setFixedTime(new Date('2026-02-10T04:30:00Z'))
    const roster: Array<Record<string, unknown>> = [...ACADEMICS_ROSTER]
    await mockAcademicsApi(page, { students: roster })
    const admissions: Array<{ student: { firstName: string; lastName: string } & Record<string, unknown>; enrollment: Record<string, unknown> }> = []
    await page.route('**/api/academics/schools/*/years/*/admissions**', (route) => {
      const body = route.request().postDataJSON()
      admissions.push(body)
      const { firstName, lastName } = body.student
      roster.push({ id: 'stu-new', studentId: 'stu-new', firstName, lastName, fullName: `${firstName} ${lastName}`, gradeLevel: '9', currentGradeLevel: '9', status: 'active', studentNumber: '004' })
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ studentId: 'stu-new', studentNumber: '004', enrollmentId: 'enr-new', outcome: 'admitted' }) })
    })

    await page.goto('/home')
    await page.getByRole('link', { name: 'Admit a student' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Admit student' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Admit student' })).toBeDisabled()

    const child = page.getByRole('region', { name: 'The child' })
    await child.getByRole('textbox', { name: 'First name' }).fill('Sunita')
    await child.getByRole('textbox', { name: 'Last name' }).fill('Gurung')
    await child.getByRole('radio', { name: 'Girl' }).check()
    // The birthday box has no accessible name, so it is found by its type.
    await child.locator('input[type="date"]').fill('2012-03-04')

    await page.getByRole('radio', { name: 'First child at this school' }).check()
    await page.getByRole('textbox', { name: 'Guardian 1 first name' }).fill('Maya')
    await page.getByRole('textbox', { name: 'Guardian 1 last name' }).fill('Gurung')
    await page.getByRole('textbox', { name: 'Guardian 1 phone' }).fill('9800000000')
    await page.getByRole('radio', { name: /^Grade 9,/ }).check()
    // The button takes the child's name once it is typed.
    await page.getByRole('button', { name: 'Admit Sunita' }).click()
    const invoices = page.getByRole('dialog', { name: 'Invoices that will be created' })
    await expect(invoices).toContainText('No invoices will be auto-created when admitting Sunita.')
    await invoices.getByRole('button', { name: 'Confirm & admit' }).click()

    await expect.poll(() => admissions.length).toBe(1)
    // What the page sent, field by field: the mocked server accepts anything.
    expect(admissions[0].student).toMatchObject({
      firstName: 'Sunita',
      lastName: 'Gurung',
      dateOfBirth: '2012-03-04',
      gender: 'female',
      currentGradeLevel: '9',
      guardians: [{ firstName: 'Maya', lastName: 'Gurung', phone: '9800000000', isPrimary: true }],
    })
    expect(admissions[0].enrollment).toMatchObject({ gradeLevel: '9' })
    await expect(page.getByRole('main').getByText(/Sunita Gurung/).first()).toBeVisible()

    await page.getByRole('link', { name: 'Students', exact: true }).first().click()
    const students = page.getByRole('grid', { name: 'Students' })
    await page.getByRole('searchbox', { name: 'Search students' }).fill('Sunita')
    await expect(students.getByRole('gridcell', { name: /^Sunita Gurung 004/ })).toBeVisible()
    await expect(students.getByRole('gridcell', { name: /^Aarav Sharma/ })).toHaveCount(0)
  })
})
