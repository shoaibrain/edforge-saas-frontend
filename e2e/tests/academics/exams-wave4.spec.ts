// spec: specs/academics/exams.md (wave 4)
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header). The
// wave-4 flags must be on for the dev server (VITE_ACAD_UI_FLAG_OVERRIDES, set
// by playwright.config.ts when it starts the server).

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockAcademicsApi } from '../../fixtures/academics'
import { EXAM_IDS, mockExamsApi } from '../../fixtures/exams'

test.describe('Exams wave 4 — TenantAdmin', () => {
  test('list: band, term strip, flags and the quick look @smoke', async ({ page }) => {
    await mockAcademicsApi(page)
    await mockExamsApi(page)
    const errors = await collectConsoleErrors(page)
    await page.goto('/academics/exams')
    const band = page.getByRole('region', { name: 'Exams this year' })
    await expect(band).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: 'Terms' })).toBeVisible()
    await expect(band.getByRole('button', { name: /ends today/ })).toBeVisible()
    await band.getByRole('button', { name: /results failed/ }).click()
    await expect(page.getByText('Showing exams whose results failed to build')).toBeVisible()
    await expect(page.getByRole('row', { name: /Second Terminal Exam/ })).toBeVisible()
    await page.getByRole('row', { name: /Second Terminal Exam/ }).click()
    const ql = page.getByRole('complementary', { name: /quick look/i })
    await expect(ql.getByRole('button', { name: 'Fix and try again' })).toBeVisible()
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })

  test('create: a draft with one paper posts the exam, then its paper', async ({ page }) => {
    await mockAcademicsApi(page)
    const state = await mockExamsApi(page)
    await page.goto('/academics/exams/new')
    await page.getByLabel(/^Exam name/).fill('Third Terminal Exam')
    const secondary = page.getByRole('group', { name: 'Secondary' })
    await secondary.getByRole('button', { name: /Grade 9/ }).click()
    await secondary.getByRole('button', { name: /Grade 10/ }).click()
    await page.getByRole('button', { name: /Add a course/ }).click()
    await expect(page.getByText(/is taught only in/)).toBeVisible()
    await page.getByRole('button', { name: /^Mathematics/ }).click()
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect.poll(() => state.writes.filter((w) => w.method === 'POST').map((w) => w.path)).toEqual(['/academics/exams', expect.stringMatching(/\/academics\/exams\/.+\/courses$/)])
    await expect(page).toHaveURL(/\/academics\/exams\/[0-9a-f-]+$/)
  })

  test('detail: start a scheduled exam from the hero', async ({ page }) => {
    await mockAcademicsApi(page)
    const state = await mockExamsApi(page)
    await page.goto(`/academics/exams/${EXAM_IDS.sendUp}`)
    await expect(page.getByRole('heading', { name: 'Send-up Exam' })).toBeVisible()
    await page.getByRole('button', { name: 'Start exam' }).click()
    const sheet = page.getByRole('alertdialog')
    await expect(sheet).toContainText('Mark sheets open')
    await sheet.getByRole('button', { name: 'Start exam' }).click()
    await expect.poll(() => state.exams.find((e) => e.examId === EXAM_IDS.sendUp)?.status).toBe('in_progress')
  })

  test('marks: a mark saved on a later page shows once every page is read', async ({ page }) => {
    await mockAcademicsApi(page)
    await mockExamsApi(page)
    await page.goto(`/academics/exams/${EXAM_IDS.midTerm}?tab=marks`)
    const cell = page.getByRole('textbox', { name: /Mark mark for Aarav Sharma/ })
    await expect(cell).toHaveValue('62')
    await expect(cell).toBeEnabled()
  })

  test('result cards: server grades, NG and the multi-grade position', async ({ page }) => {
    await mockAcademicsApi(page)
    await mockExamsApi(page)
    await page.goto(`/academics/exams/${EXAM_IDS.unitTest}?tab=cards`)
    await expect(page.getByText('Position (all grades)')).toBeVisible()
    await expect(page.getByRole('button', { name: /with an NG/ })).toBeVisible()
    await page.getByRole('row', { name: /Chandra Thapa/ }).click()
    await expect(page.getByText(/Theory 20 is below its pass mark of 27/)).toBeVisible()
  })

  test('course page: About and Classes tabs', async ({ page }) => {
    await mockAcademicsApi(page)
    await mockExamsApi(page)
    await page.goto('/academics/curriculum/33333333-3333-4333-8333-000000000001')
    await expect(page.getByRole('heading', { name: 'Mathematics' })).toBeVisible()
    await expect(page.getByRole('tab', { name: /About/ })).toBeVisible()
    await page.getByRole('tab', { name: /Classes/ }).click()
    await expect(page).toHaveURL(/tab=sections/)
  })

  test('overview: to do today puts the exam ending today first', async ({ page }) => {
    await mockAcademicsApi(page)
    await mockExamsApi(page)
    await page.goto('/academics')
    await expect(page.getByRole('heading', { name: 'To do today' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Mid-term Exam ends today/ })).toBeVisible()
    await expect(page.getByText('Exams · where each one is')).toBeVisible()
  })
})

test.describe('Exams wave 4 — Principal before B1', () => {
  test.use({ role: 'Principal' })

  test('is refused with plain words and no exam controls', async ({ page }) => {
    await mockAcademicsApi(page)
    await mockExamsApi(page)
    await page.goto('/academics/exams')
    await expect(page.getByText('Exams are not turned on for your role yet')).toBeVisible()
    await expect(page.getByText('Create exam')).toHaveCount(0)
  })
})
