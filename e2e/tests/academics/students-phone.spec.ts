// Wave M3 (#717 spec §5.3): the student list on a phone. Runs in the phone
// projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Students on a phone', () => {
  test('one list of rows with Show, search and the job in the dock, no table @phone', async ({ page }) => {
    await mockAcademicsApi(page)
    const asked: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/academics/students?')) asked.push(r.url())
    })
    await page.goto('/academics/students')
    // The dock owns search on a phone, and carries the list's one job.
    const dock = page.getByRole('navigation', { name: 'Main' })
    await expect(dock.getByRole('button', { name: 'Name, ID or parent' })).toBeVisible()
    await expect(dock.getByRole('button', { name: 'Admit a student' })).toBeVisible()
    // A phone row opens the student's record, so it is a link.
    const aarav = page.getByRole('list', { name: 'Students' }).getByRole('link', { name: /Aarav Sharma/ })
    await expect(aarav).toBeVisible()
    expect(asked.some((u) => u.includes('limit=500'))).toBe(true)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(aarav)
    await page.getByRole('button', { name: /^Show: All/ }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })
})
