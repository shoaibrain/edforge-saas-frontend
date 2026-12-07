// HQ QA (#978): on Students at 1280 the STATUS column was cut off by the
// table's edge, beside Quick look and with long names. The student cell now
// takes what the other columns leave and truncates the name, and the
// guardian's name truncates too, so Status and the row chevron stay inside
// the table.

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
    ['without Quick look', '/academics/students?status=all'],
    ['beside Quick look', `/academics/students?status=all&sel=${LONG[0].id}`],
  ] as const) {
    test(`Status is inside the table ${name}`, async ({ page }) => {
      await mockAcademicsApi(page, { students: LONG })
      await page.goto(url)
      const table = page.getByRole('table', { name: /students/i })
      await expect(page.locator('tr[data-student-row]').first()).toBeVisible()
      const fit = await table.evaluate((el) => {
        const wrap = el.parentElement!
        const right = wrap.getBoundingClientRect().right
        const status = Array.from(el.querySelectorAll('thead th')).find((th) => /status/i.test(th.textContent ?? ''))!
        return { overflow: wrap.scrollWidth - wrap.clientWidth, statusRight: status.getBoundingClientRect().right, right }
      })
      expect(fit.overflow, 'the table does not scroll sideways').toBeLessThanOrEqual(0)
      expect(fit.statusRight).toBeLessThanOrEqual(fit.right)
    })
  }
})
