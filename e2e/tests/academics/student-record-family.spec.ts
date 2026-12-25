/**
 * A family on a student's record: a parent opens their own children and a student their own record, nobody
 * else's, and the page never asks for a staff read. What the server cuts from a family's copy is the server's
 * own test; this holds the browser's side.
 */
import { expect, test } from '../../fixtures/test'
import { mockSampleSchool, sampleRoute } from '../../fixtures/sample-school'
import { SAMPLE, studentNamed } from '../../../test-utils/fixtures/sample-school'

const ethan = studentNamed('Ethan Carter')
const mine = sampleRoute('academics-students-record', '/academics/students/$studentId')
const PAGES = ['', 'attendance', 'grades', 'fees', 'family', 'health', 'details', 'documents', 'history', 'guardians']

/** Reads no family copy of this page may make. */
const STAFF_ONLY = [/health-alerts/, /\/family(\?|$)/, /\/timeline/, /\/exams\//, /duplicate/, /\/contacts/, /\/finance\/accounts/]

for (const [persona, role] of [['parent', 'Parent'], ['student', 'Student']] as const) {
  test.describe(`the ${persona}`, () => {
    test.use({ role })

    test('reads their own record on every page without a staff read', async ({ page }) => {
      test.slow()
      await mockSampleSchool(page, { persona })
      const asked: string[] = []
      page.on('request', (r) => {
        const url = new URL(r.url())
        if (url.pathname.includes('/academics/') || url.pathname.includes('/finance/')) asked.push(`${r.method()} ${url.pathname}${url.search}`)
      })
      for (const tab of PAGES) {
        await page.goto(tab ? `${mine}?tab=${tab}` : mine)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await page.waitForLoadState('networkidle')
      }
      expect(asked.filter((a) => STAFF_ONLY.some((re) => re.test(a)))).toEqual([])
      expect(asked.filter((a) => !a.startsWith('GET '))).toEqual([])
      if (persona === 'student') expect(asked.filter((a) => a.includes('/finance/invoices'))).toEqual([])
      await page.goto(`${mine}?tab=history`)
      await expect(page.getByRole('heading', { level: 1, name: /Ethan Carter/ })).toBeVisible()
    })

    test('is offered papers only where the server would open them', async ({ page }) => {
      await mockSampleSchool(page, { persona })
      await page.goto(mine)
      await expect(page.getByRole('button', { name: /^Health/ })).toBeVisible()
      // The school has not turned papers on for parents; a student always reads their own.
      await expect(page.getByRole('button', { name: 'Papers' })).toHaveCount(persona === 'student' ? 1 : 0)
    })

    test('gets nothing of another family’s child', async ({ page }) => {
      await mockSampleSchool(page, { persona })
      const other = SAMPLE.students.find((s) => s.familyId !== ethan.familyId)!
      for (const tab of ['', '?tab=details', '?tab=family']) {
        await page.goto(mine.replace(ethan.id, other.id) + tab)
        await page.waitForLoadState('networkidle')
        await expect(page.getByText(`${other.firstName} ${other.lastName}`)).toHaveCount(0)
      }
    })

    test('is still refused the Students list', async ({ page }) => {
      await mockSampleSchool(page, { persona })
      await page.goto('/academics/students')
      await expect(page.getByText('Students is for school staff')).toBeVisible()
    })
  })
}
