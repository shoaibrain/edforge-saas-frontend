// Wave M3 (#717 spec §5.3): the student list on a phone. Runs in the phone
// projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Students on a phone', () => {
  test('one paged list of rows with search and filters, no table @phone', async ({ page }) => {
    await mockAcademicsApi(page)
    const asked: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/academics/students?')) asked.push(r.url())
    })
    await page.goto('/academics/students')
    await expect(page.getByRole('searchbox')).toBeVisible()
    await expect(page.getByRole('link', { name: /Aarav Sharma/ })).toBeVisible()
    expect(asked.some((u) => u.includes('limit=25'))).toBe(true)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectFieldFontSize(page)
    await expectTapTargets(page.getByRole('link', { name: /Aarav Sharma/ }))
    await page.getByRole('button', { name: /Filters/ }).click()
    await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible()
  })
})
