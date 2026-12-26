/**
 * Figure parity (S3-21, #864; closes #632).
 *
 * Serves the parity school through page.route (e2e/fixtures/scale.ts) and, at
 * phone, tablet and desktop width, reads every shared figure each surface
 * shows by its data-testid ("figure-<name>", raw value in data-value): owed,
 * late, paid so far, students, classrooms, the attendance sentence (marked,
 * classrooms taken), exams ready to publish, payments received today and
 * classrooms expected today (#1098). "Marked" is students marked of
 * the school's enrolled on Academics, Students and Classrooms › Attendance
 * alike (#976 QA P0-2). One figure has one value on
 * every surface that shows it (L-1, L-2, L-15, L-23).
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../fixtures/test'
import { mockSchoolAtScale, serveParityCalendar } from '../fixtures/scale'
import { PARITY_IDS, PARITY_TODAY } from '../../test-utils/fixtures/parity-school'

const VIEWPORTS = {
  phone: { width: 375, height: 812 },
  tablet: { width: 820, height: 1180 },
  desktop: { width: 1280, height: 800 },
} as const
type Size = keyof typeof VIEWPORTS

/**
 * Every surface that shows a shared figure (Home's tile and its financial overview card both show owed).
 * Classrooms › Attendance folded into the Academics overview (S10-01); the Classrooms page's band shows
 * the classrooms taken today.
 */
const SURFACES = ['/home', '/finance', '/finance/accounts', '/finance/accounts?view=bills', '/academics', '/academics/students', '/academics/classrooms']

/** Two exams with results built and draft cards left: "2 exams ready to publish" (L-23). */
async function serveReadyExams(page: Page): Promise<void> {
  const exam = (examId: string, examName: string, endDate: string) => ({
    examId,
    examName,
    schoolId: PARITY_IDS.schoolId,
    tenantId: PARITY_IDS.tenantId,
    academicYearId: PARITY_IDS.academicYearId,
    examType: 'terminal',
    gradeLevels: ['9', '10'],
    status: 'closed',
    resultGenerationStatus: 'generated',
    startDate: '2026-11-20',
    endDate,
    // Three draft cards each, on the list item (#976 QA P1-1): the surfaces read no result cards to count them.
    resultCardsDraftCount: 3,
    resultCardsPublishedCount: 0,
    version: 2,
    createdAt: '2026-10-01T09:00:00.000Z',
    updatedAt: `${endDate}T09:00:00.000Z`,
  })
  const exams = [exam('exam-ready-1', 'Second Terminal Exam', '2026-11-27'), exam('exam-ready-2', 'Unit Test 3', '2026-11-30')]
  const isGet = (r: { request(): { method(): string } }) => r.request().method() === 'GET'
  await page.route((u) => u.pathname === '/api/academics/exams', (r) => (isGet(r) ? r.fulfill({ json: { items: exams, hasMore: false, total: exams.length } }) : r.fallback()))
}

/** Figures that must be read on at least two surfaces somewhere, or the parity check says nothing. */
// Today (approved design) has no "exams ready to publish" or "classrooms expected today" figure, and no other
// surface shows either to the admin this signs in, so neither can be compared. Today's late money and
// today's payments are compared with Finance's.
// The approved Academics overview draws no "marked" figure (it names the classes still to take attendance),
// so no surface is left to compare it with. Where one still shows it, the check above holds it to one value.
const MUST_COMPARE = ['owed', 'late', 'students', 'classroomsTaken', 'paymentsToday']

const QUIET_MS = 2_000
const CAP_MS = 20_000

async function settle(page: Page, route: string): Promise<void> {
  let inFlight = 0
  let last = Date.now()
  const start = () => {
    inFlight++
    last = Date.now()
  }
  const end = () => {
    inFlight = Math.max(0, inFlight - 1)
    last = Date.now()
  }
  page.on('request', start)
  page.on('requestfinished', end)
  page.on('requestfailed', end)
  const started = Date.now()
  await page.goto(route)
  while (Date.now() - started < CAP_MS) {
    if (inFlight === 0 && Date.now() - last >= QUIET_MS) break
    await page.waitForTimeout(250)
  }
  page.off('request', start)
  page.off('requestfinished', end)
  page.off('requestfailed', end)
}

type Reading = { name: string; value: string; where: string }

async function readFigures(page: Page, where: string): Promise<Reading[]> {
  const found = await page.locator('[data-testid^="figure-"]').evaluateAll((els) =>
    els
      // A figure on a screen the person cannot see (a hidden breakpoint twin) is not shown.
      .filter((el) => (el as HTMLElement).offsetParent !== null || el.tagName === 'SECTION')
      .map((el) => ({ name: (el.getAttribute('data-testid') ?? '').replace(/^figure-/, ''), value: el.getAttribute('data-value') ?? '' })),
  )
  return found.map((f) => ({ ...f, where }))
}

test.describe('figure parity @smoke', () => {
  test('one figure, one value on every surface and width', async ({ page, captured }) => {
    test.setTimeout(300_000)
    // The fixture's day, mid-morning in the school's time zone, on the page and in the mock alike.
    await page.clock.setFixedTime(new Date(`${PARITY_TODAY}T05:15:00Z`))
    await mockSchoolAtScale(page, 'TenantAdmin', { today: PARITY_TODAY })
    await serveReadyExams(page)
    await serveParityCalendar(page)
    const readings: Reading[] = []
    for (const size of Object.keys(VIEWPORTS) as Size[]) {
      await page.setViewportSize(VIEWPORTS[size])
      for (const route of SURFACES) {
        await page.goto('about:blank')
        await settle(page, route)
        readings.push(...(await readFigures(page, `${route} @${size}`)))
      }
    }

    const byName = new Map<string, Reading[]>()
    for (const r of readings) byName.set(r.name, [...(byName.get(r.name) ?? []), r])
    console.log(
      `\nFigure parity\n${[...byName.entries()].map(([name, rs]) => `${name.padEnd(16)} ${rs.map((r) => `${r.value} (${r.where})`).join(', ')}`).join('\n')}\n`,
    )

    const disagree = [...byName.entries()]
      .filter(([, rs]) => new Set(rs.map((r) => r.value)).size > 1)
      .map(([name, rs]) => `${name}: ${rs.map((r) => `${r.value} on ${r.where}`).join('; ')}`)
    expect(disagree, 'A shared figure differs between surfaces').toEqual([])

    // A phone tile and a desktop band on one route are two surfaces: count route and width.
    const surfacesOf = (name: string) => new Set((byName.get(name) ?? []).map((r) => r.where)).size
    const thin = MUST_COMPARE.filter((name) => surfacesOf(name) < 2).map((name) => `${name}: on ${surfacesOf(name)} surface(s)`)
    expect(thin, 'Each compared figure is read on two surfaces or more').toEqual([])
    expect([...new Set(captured.unmocked)], 'API calls only the catch-all answered').toEqual([])
  })
})
