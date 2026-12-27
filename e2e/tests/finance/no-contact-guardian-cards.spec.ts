// The guardian cards on a student's Family tab: a "no contact" mark on a brother's or sister's record holds there too.

import { test, expect } from '../../fixtures/test'
import type { Page } from '@playwright/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { SCHOOL_ID, studentFamily } from '../../fixtures/finance'

const NUMBER = '9841000001'
const CHILD = '11111111-1111-4111-8111-111111111111'
const SIBLING = '22222222-2222-4222-8222-222222222222'

async function mock(page: Page, sibling: 'marked' | 'clear' | 'refused') {
  await mockAcademicsApi(page)
  await page.route(/\/api\/academics\/students\/[0-9a-f-]{36}(\/profile)?(\?|$)/, (route) => {
    const url = new URL(route.request().url())
    const id = url.pathname.split('/')[4]!
    // As the server does: a school role's read must name the school, and a teacher gets 404 for a child they don't teach.
    if (id === SIBLING && !url.searchParams.get('schoolId')) return route.fulfill({ status: 400, json: { message: 'Missing required parameter: schoolId' } })
    if (id === SIBLING && sibling === 'refused') return route.fulfill({ status: 404, json: { message: 'Student not found' } })
    const marked = id === SIBLING && sibling === 'marked'
    return route.fulfill({
      json: {
        studentId: id,
        schoolId: SCHOOL_ID,
        firstName: 'Sam',
        lastName: 'Example',
        status: 'active',
        currentGradeLevel: '9',
        classrooms: [],
        guardians: [{ guardianId: `g-${id}`, firstName: 'Ram', lastName: 'Sharma', phone: NUMBER, relationship: 'father', isPrimary: true, ...(marked && { contactRestricted: true }) }],
      },
    })
  })
  const family = studentFamily({ siblings: [{ studentId: SIBLING, studentName: 'Sam Example', status: 'active' }] })
  await page.route(`**/api/academics/students/${CHILD}/family**`, (route) => route.fulfill({ json: family }))
}

for (const role of ['TenantAdmin', 'Principal', 'VicePrincipal', 'Teacher', 'Accountant', 'Staff', 'Counselor', 'Nurse'] as const) {
  test.describe(role, () => {
    test.use({ role })
    for (const sibling of ['marked', 'clear', 'refused'] as const) {
      test(`a ${sibling} sibling record`, async ({ page }) => {
        await mock(page, sibling)
        const read = page.waitForResponse((r) => r.url().includes(`/students/${SIBLING}`))
        await page.goto(`/academics/students/${CHILD}?tab=family`)
        await read
        const parents = page.getByRole('region', { name: 'Parents' })
        const call = parents.getByRole('button', { name: 'Call' })
        if (sibling === 'clear') {
          await expect(parents).toContainText(NUMBER)
          return expect(call).toHaveCount(1)
        }
        // A marked record, or one this reader may not open: no number and no call; a refused one says to ask the office.
        await expect(parents).toContainText(sibling === 'marked' ? /do not contact/i : /ask the office/i)
        await expect(parents).not.toContainText(NUMBER)
        await expect(call).toHaveCount(0)
      })
    }
  })
}
