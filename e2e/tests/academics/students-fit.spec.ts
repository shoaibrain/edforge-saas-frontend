// HQ QA (#978): on Students at 1280 the last column was cut off by the
// table's edge, beside Quick look and with long names. The student cell takes
// what the other columns leave and truncates the name, so the last column
// stays inside the table.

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
    ['without Quick look', '/academics/students'],
    ['beside Quick look', `/academics/students?sel=${LONG[0].id}`],
  ] as const) {
    test(`the last column is inside the table ${name}`, async ({ page }) => {
      await mockAcademicsApi(page, { students: LONG })
      await page.goto(url)
      const table = page.getByRole('grid', { name: /students/i })
      await expect(page.locator('tr[data-row-id]').first()).toBeVisible()
      const fit = await table.evaluate((el) => {
        let wrap = el.parentElement!
        while (getComputedStyle(wrap).display === 'contents') wrap = wrap.parentElement!
        const right = wrap.getBoundingClientRect().right
        const last = Array.from(el.querySelectorAll('thead th')).at(-1)!
        return { overflow: wrap.scrollWidth - wrap.clientWidth, lastRight: last.getBoundingClientRect().right, right }
      })
      expect(fit.overflow, 'the table does not scroll sideways').toBeLessThanOrEqual(0)
      // Safari rounds a column a few hundredths past its box.
      expect(fit.lastRight).toBeLessThanOrEqual(fit.right + 0.5)
    })
  }
})
