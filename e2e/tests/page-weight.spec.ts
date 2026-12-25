/**
 * The scripts each daily page downloads, from a cold start with a mocked
 * session. Unlike the bundle total, a cap here moves only when the page itself
 * gets heavier, not when another page is added to the app.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import { test, expect } from '../fixtures/test'
import { mockSchoolAtScale, SCALE_SECTIONS } from '../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay, settle } from '../fixtures/core-routes'
import { overWeight, totalKb, watchScripts } from '../fixtures/page-weight'
import type { E2ERole } from '../fixtures/roles'
import { PARITY_STUDENTS } from '../../test-utils/fixtures/parity-school'

const CLASS_ID = '11111111-1111-4111-8111-111111111111'
const STUDENT_ID = '22222222-2222-4222-8222-222222222222'

interface Budget {
  role: E2ERole
  route: string
  capKb: number
}

const BUDGETS: Record<string, Budget> = JSON.parse(readFileSync(fileURLToPath(new URL('../page-weight-budgets.json', import.meta.url)), 'utf8')).pages

// A phone, where the shell fetches only what the page needs (a desktop also fetches other areas when idle).
// The service worker would answer some requests itself; every script must come over the network here.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' })

async function open(page: Page, { role, route }: Budget) {
  await freezeSchoolDay(page)
  await mockSchoolAtScale(page, role, { today: SCHOOL_DAY })
  // The school-wide mocks answer lists only; a class and a record need their own, under the UUIDs those pages require.
  const one = (path: string, body: unknown) =>
    page.route((u) => u.pathname === path, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }))
  await one(`/api/academics/sections/${CLASS_ID}`, { ...SCALE_SECTIONS[0], sectionId: CLASS_ID, id: CLASS_ID })
  const student = { ...PARITY_STUDENTS[0], studentId: STUDENT_ID, id: STUDENT_ID }
  await one(`/api/academics/students/${STUDENT_ID}`, student)
  await one(`/api/academics/attendance/student/${STUDENT_ID}`, [])
  await one(`/api/academics/students/${STUDENT_ID}/profile`, {
    ...student,
    currentEnrollment: { enrollmentId: 'enr-1', academicYearId: 'ay-1', academicYearName: '2026-27', gradeLevel: student.gradeLevel, enrollmentDate: '2026-04-14', status: 'active' },
  })
  const loaded = watchScripts(page)
  await page.goto(route)
  await settle(page)
  return loaded()
}

test.describe('page weight @smoke', () => {
  for (const [name, budget] of Object.entries(BUDGETS)) {
    test.describe(name, () => {
      test.use({ role: budget.role })
      test(`stays within ${budget.capKb} KB`, async ({ page }) => {
        const { scripts, failures } = await open(page, budget)
        console.log(`page weight ${name}: ${totalKb(scripts)} KB in ${scripts.length} scripts (cap ${budget.capKb})`)
        // A page that failed to open would pass by downloading less than it does.
        expect(new URL(page.url()).pathname).toBe(new URL(budget.route, page.url()).pathname)
        await expect(page.getByText(/not found|couldn.t open|didn.t load/i)).toHaveCount(0)
        expect(failures).toEqual([])
        expect(overWeight(name, scripts, budget.capKb)).toBeNull()
      })
    })
  }

  test.describe('a script that does not arrive', () => {
    const today = BUDGETS['today-admin']
    test.use({ role: today.role })
    test('is reported, not left out of the total', async ({ page }) => {
      await page.route('**/missing-script.js', (route) => route.fulfill({ status: 404, body: '' }))
      await page.addInitScript(() => {
        window.addEventListener('DOMContentLoaded', () => {
          document.head.appendChild(Object.assign(document.createElement('script'), { src: '/missing-script.js' }))
        })
      })
      const { failures } = await open(page, today)
      expect(failures).toContain('404 /missing-script.js')
    })
  })

  test.describe('a heavy library slipping into Today', () => {
    const today = BUDGETS['today-admin']
    test.use({ role: today.role })
    test('fails the cap', async ({ page }) => {
      // The spreadsheet reader, which must only ever load on Import.
      const library = createRequire(fileURLToPath(new URL('../../apps/academics/package.json', import.meta.url))).resolve('xlsx')
      await page.route('**/slipped-in-library.js', (route) => route.fulfill({ contentType: 'application/javascript', body: readFileSync(library) }))
      await page.addInitScript(() => {
        window.addEventListener('DOMContentLoaded', () => {
          document.head.appendChild(Object.assign(document.createElement('script'), { src: '/slipped-in-library.js' }))
        })
      })
      const { scripts } = await open(page, today)
      expect(scripts.map((s) => s.path)).toContain('/slipped-in-library.js')
      expect(overWeight('today-admin', scripts, today.capKb)).toContain('/slipped-in-library.js')
    })
  })
})
