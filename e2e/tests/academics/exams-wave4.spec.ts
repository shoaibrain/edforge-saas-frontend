// spec: specs/academics/exams.md (wave 4)
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).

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

  test('create: a draft with one paper posts the exam, then its papers', async ({ page }) => {
    await mockAcademicsApi(page)
    const state = await mockExamsApi(page)
    await page.goto('/academics/exams/new')
    // A new exam is one step at a time (#1207): kind and term, grades, name and dates, papers.
    const next = page.getByRole('button', { name: 'Next', exact: true })
    await next.click()
    const secondary = page.getByRole('group', { name: 'Secondary' })
    await secondary.getByRole('button', { name: /Grade 9/ }).click()
    await secondary.getByRole('button', { name: /Grade 10/ }).click()
    await next.click()
    await page.getByLabel(/^Exam name/).fill('Third Terminal Exam')
    await next.click()
    // Eligible courses start ticked. #1743: a course taught in only some of the exam's grades is a paper for those grades.
    await expect(page.getByText(/Sat by (Grade )?10/).first()).toBeVisible()
    const day = page.getByLabel('Mathematics exam day', { exact: true })
    const firstDay = await day.locator('option').nth(1).getAttribute('value')
    await day.selectOption(firstDay!)
    await page.getByLabel('Mathematics start time', { exact: true }).fill('06:00')
    await page.getByLabel('Mathematics end time', { exact: true }).fill('09:00')
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect.poll(() => state.writes.filter((w) => w.method === 'POST').length).toBe(5)
    const papers = state.writes.filter((w) => w.method === 'POST' && /\/courses$/.test(w.path)).map((w) => w.body as Record<string, unknown>)
    expect(papers.find((b) => b.courseId === '33333333-3333-4333-8333-000000000001')).toMatchObject({ sittingDate: firstDay, startTime: '06:00', endTime: '09:00' })
    expect(papers.find((b) => b.courseId === '33333333-3333-4333-8333-000000000004')).not.toHaveProperty('sittingDate')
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
    const cell = page.getByRole('textbox', { name: /^Mark for Aarav Sharma/ })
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

  test('overview: the Exams column counts the exams ready to publish and opens them', async ({ page }) => {
    await mockAcademicsApi(page)
    await mockExamsApi(page)
    await page.goto('/academics')
    await expect(page.getByRole('heading', { level: 1, name: 'Academics' })).toBeVisible()
    await expect(page.getByTestId('figure-readyToPublish')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Academics today' }).getByText('ready to publish', { exact: true })).toBeVisible()
    // The exams pipeline under the band names the same ready exams.
    await expect(page.getByRole('region', { name: 'Exams this year' })).toContainText('ready to publish')
  })
})

test.describe('Exams wave 4 — Principal before B1', () => {
  test.use({ role: 'Principal' })

  test('is refused with plain words and no exam controls', async ({ page }) => {
    await mockAcademicsApi(page)
    // Before B1 the server refuses school roles on exams (403); the role's own grants do not.
    await mockExamsApi(page, { refuse: true })
    await page.goto('/academics/exams')
    await expect(page.getByText('Exams are not turned on for your role yet')).toBeVisible()
    await expect(page.getByText('Create exam')).toHaveCount(0)
  })
})
