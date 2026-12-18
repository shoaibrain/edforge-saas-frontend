// Wave M3 (#717 spec §5.3, Marks.png): exam marks on a phone, one student per
// row, never a spreadsheet. Runs in the phone projects (@phone).
// Remote route — requires served remotes (see overview.spec.ts header).

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { EXAM_IDS, MID_MATH, mockExamsApi } from '../../fixtures/exams'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

const URL = `/academics/exams/${EXAM_IDS.midTerm}?tab=marks&paper=${MID_MATH}&grade=9`

test.describe('Exam mark entry on a phone', () => {
  test('a mark typed with the number pad saves in one bulk write @phone', async ({ page }) => {
    await mockAcademicsApi(page)
    const state = await mockExamsApi(page)
    await page.goto(URL)
    await expect(page.getByRole('button', { name: /^To do/ })).toHaveAttribute('aria-pressed', 'true')
    const field = page.getByRole('textbox', { name: /mark for Bhavna Poudel/i })
    await expect(field).toHaveAttribute('inputmode', 'numeric')
    await field.fill('75')
    await expect(page.getByRole('button', { name: 'Next' })).toBeVisible()
    // Tap away on the title to put the number pad down. Not a corner of the page: held sideways
    // the step's Back sits in the top-left corner, and a tap there leaves the step. Upright the
    // title sits in the shell's task bar, between its Cancel and its end.
    const taskBar = page.locator('[data-task-bar]')
    if (await taskBar.isVisible()) await taskBar.click()
    else await page.getByRole('heading', { level: 1, name: 'Mathematics marks' }).click()
    await page.getByRole('button', { name: 'Save 1 mark' }).click()
    await expect.poll(() => state.writes.filter((w) => w.path.endsWith('/scores/bulk')).length).toBe(1)
  })

  test('meets the phone rules: no table, no sideways scroll, 16px fields, 44px save @phone', async ({ page }) => {
    await mockAcademicsApi(page)
    await mockExamsApi(page)
    await page.goto(URL)
    await expect(page.getByRole('textbox', { name: /mark for Bhavna Poudel/i })).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectFieldFontSize(page)
    await expectTapTargets(page.getByRole('textbox', { name: /mark for Bhavna Poudel/i }))
  })

  test('reads in Nepali without sideways scroll @phone', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('edforge-language-choice', 'ne')
      window.localStorage.setItem('edforge-language', 'ne')
    })
    await mockAcademicsApi(page)
    await mockExamsApi(page)
    await page.goto(URL)
    await expect(page.getByRole('button', { name: /^बाँकी/ })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})
