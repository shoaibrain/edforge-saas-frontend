// spec: docs/responsiveness-sprint-plan.md (P2c — ResultCardsDrawer on the shared Drawer)
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// ResultCardsDrawer is now the shared @edforge/ui Drawer with
// bodyLayout="fill" (each view owns its scroll area and footer). Opens from
// the exam detail page; Headless UI provides Esc + focus restore (replacing
// the drawer's old hand-rolled focus and Esc effects).

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { E2E_TENANT } from '../../fixtures/role-data.mjs'

// The exam route validates the id shape, so use a UUID.
const EXAM_ID = '0199a000-0000-7000-8000-000000000001'

test.describe('Exam result cards drawer', () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page)
    const exam = {
      examId: EXAM_ID,
      schoolId: E2E_TENANT.schoolId,
      academicYearId: E2E_TENANT.academicYearId,
      termId: 'term-1',
      examName: 'First Term 2083',
      examType: 'First Term',
      status: 'published',
      gradeLevels: ['9'],
      startDate: '2026-06-01',
      endDate: '2026-06-10',
    }
    await page.route(`**/api/academics/exams/${EXAM_ID}`, (r) => r.fulfill({ json: exam }))
    await page.route(`**/api/academics/exams/${EXAM_ID}?**`, (r) => r.fulfill({ json: exam }))
    await page.route('**/api/academics/result-cards**', (r) => r.fulfill({ json: { items: [] } }))
  })

  test('opens from the exam page with the list view; Esc closes and restores focus @smoke', async ({
    page,
  }) => {
    await page.goto(`/academics/exams/${EXAM_ID}`)
    const trigger = page.getByRole('button', { name: 'Result Cards' }).first()
    await trigger.click()

    const drawer = page.getByRole('dialog', { name: 'Result Cards' })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByText('First Term 2083', { exact: false })).toBeVisible()
    await expect(drawer.getByText('No Result Cards Yet')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })
})
