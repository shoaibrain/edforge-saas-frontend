// HQ QA (#978): at 1280, beside the quick look and with long names, every
// column stays inside the table and nothing scrolls sideways (AC-03 kit table).

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'

const LONG = Array.from({ length: 6 }, (_, i) => {
  const n = String(i + 1).padStart(3, '0')
  const id = `00000000-0000-4000-8000-000000000${n}`
  return {
    id,
    studentId: id,
    firstName: `Prashant${n}`,
    lastName: 'Khadka-Bhattarai',
    fullName: `Prashant${n} Khadka-Bhattarai`,
    gradeLevel: '9',
    currentGradeLevel: '9',
    status: i % 2 ? 'pending' : 'active',
    studentNumber: n,
    guardians: [{ guardianId: `g${n}`, firstName: 'Bishnu Prasad', lastName: 'Khadka-Bhattarai', relationship: 'father', phone: '9841000000', isPrimary: true }],
  }
})

test.describe('Students table fits at 1280', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  for (const [name, url] of [
    ['without the quick look', '/academics/students'],
    ['beside the quick look', `/academics/students?sel=${LONG[0].id}`],
  ] as const) {
    test(`the last column is inside the table ${name}`, async ({ page }) => {
      await mockAcademicsApi(page, { students: LONG })
      await page.goto(url)
      const grid = page.getByRole('grid', { name: 'Students' })
      await expect(grid.locator('[data-row-id]').first()).toBeVisible({ timeout: 30_000 })
      const fit = await grid.evaluate((el) => {
        const heads = Array.from(el.querySelectorAll('th, [role="columnheader"]'))
        const page = document.scrollingElement!
        return { overflow: Math.max(el.scrollWidth - el.clientWidth, page.scrollWidth - page.clientWidth), lastRight: heads[heads.length - 1]!.getBoundingClientRect().right, right: el.getBoundingClientRect().right }
      })
      expect(fit.overflow, 'the table does not scroll sideways').toBeLessThanOrEqual(0)
      expect(fit.lastRight).toBeLessThanOrEqual(fit.right + 0.5)
    })
  }
})
