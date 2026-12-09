/**
 * Year planner writes (S5-09, #882): every write the P-8 planner makes, with
 * its exact payload, against a mocked school (no tenant is touched). Terms
 * with their exam week, holidays (add, delete; calendar blocks), the school week, opening a
 * year with an override reason, making a year current, the rollover dry run
 * and create, a bell set and a class period. Status and rollover are proven
 * here and never on the shared internal-dev tenant: a closed year cannot
 * reopen.
 *
 * The school is the scale mock's (e2e/fixtures/scale.ts) with the planner's
 * own reads served on top: the school's years, terms, holidays (calendar
 * blocks), PABSON holiday seeds, bell sets and class periods. Routes
 * registered last record every POST / PUT / PATCH / DELETE under the school
 * and on /calendar-blocks and answer them the way the server does.
 */

import type { Locator, Page, Route } from '@playwright/test'
import { bsRange, bsToGregorian } from '@edforge/date-utils'
import { test, expect } from '../fixtures/test'
import { mockSchoolAtScale } from '../fixtures/scale'

const SCHOOL = 'school-e2e'
const Y83 = 'ay-2082-2083'
const Y84 = 'ay-2083-2084'
const TODAY = '2026-12-07' // Monday 21 Mangsir 2083
const BASE = `/api/schools/${SCHOOL}`

const bs = (y: number, m: number, d: number) => bsToGregorian(y, m, d)
const R83 = bsRange(2083)!
const R84 = bsRange(2084)!

type Write = { method: string; path: string; body: unknown }
type Answer = (body: unknown) => { status: number; body?: unknown }

interface PlannerSchool {
  /** 2083's status: open by default. The school week is locked while any year is open. */
  y83?: 'planning' | 'active'
  with2084?: 'planning' | 'active'
  terms?: Record<string, unknown>[]
  /** The year's calendar blocks (holidays and breaks, #976 QA P1-4). */
  blocks?: Record<string, unknown>[]
  bellSets?: Record<string, unknown>[]
  classPeriods?: Record<string, unknown>[]
  /** Answers for one write, keyed `METHOD path` (path without /api). */
  answers?: Record<string, Answer>
}

const year = (yearId: string, name: string, r: { start: string; end: string }, status: string, isCurrent: boolean) => ({
  id: yearId,
  yearId,
  schoolId: SCHOOL,
  name,
  shortName: name,
  status,
  isCurrent,
  startDate: r.start,
  endDate: r.end,
  calendarSystem: 'bikram_sambat',
  terms: [],
})

/** The planner's reads on top of the scale school, and a recorder for every write. */
async function servePlanner(page: Page, school: PlannerSchool = {}): Promise<Write[]> {
  const writes: Write[] = []
  const years = [year(Y83, '2083', R83, school.y83 ?? 'active', true), ...(school.with2084 ? [year(Y84, '2084', R84, school.with2084, false)] : [])]
  const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  const isGet = (route: Route) => route.request().method() === 'GET'
  const path = (route: Route) => new URL(route.request().url()).pathname

  await page.route((u) => u.pathname === `${BASE}/academic-years`, (r) => (isGet(r) ? json(r, { items: years, hasMore: false }) : r.fallback()))
  await page.route((u) => u.pathname === `${BASE}/academic-years/current`, (r) => (isGet(r) ? json(r, years[0]) : r.fallback()))
  await page.route((u) => /\/academic-years\/[^/]+\/grading-periods$/.test(u.pathname), (r) =>
    isGet(r) ? json(r, { items: path(r).includes(Y83) ? (school.terms ?? []) : [], hasMore: false }) : r.fallback(),
  )
  await page.route((u) => u.pathname === '/api/calendar-blocks', (r) =>
    isGet(r) ? json(r, { items: new URL(r.request().url()).searchParams.get('academicYearId') === Y83 ? (school.blocks ?? []) : [], hasMore: false }) : r.fallback(),
  )
  await page.route((u) => u.pathname === '/api/holiday-seeds', (r) => json(r, { appliedFallback: 'none', seed: null }))
  await page.route((u) => u.pathname === `${BASE}/bell-schedules`, (r) => (isGet(r) ? json(r, { items: school.bellSets ?? [], hasMore: false }) : r.fallback()))
  await page.route((u) => u.pathname === `${BASE}/class-periods`, (r) => (isGet(r) ? json(r, { items: school.classPeriods ?? [], hasMore: false }) : r.fallback()))

  // Registered last, so it sees every write first.
  await page.route((u) => u.pathname.startsWith(`${BASE}/`) || u.pathname.startsWith('/api/calendar-blocks'), (r) => {
    const method = r.request().method()
    if (method === 'GET') return r.fallback()
    const url = new URL(r.request().url())
    const p = url.pathname.replace(/^\/api/, '') + (url.pathname.startsWith('/api/calendar-blocks') ? url.search : '')
    const body = r.request().postDataJSON?.() ?? null
    writes.push({ method, path: p, body })
    const answer = school.answers?.[`${method} ${p}`]
    if (answer) {
      const res = answer(body)
      return json(r, res.body ?? null, res.status)
    }
    if (method === 'DELETE') return r.fulfill({ status: 204, body: '' })
    return json(r, { ...(body as object), termId: 'gp-new', blockId: 'blk-new', bellScheduleId: 'bell-new', periodId: 'p-new' }, method === 'POST' ? 201 : 200)
  })
  return writes
}

async function open(page: Page, route: string): Promise<void> {
  await page.goto(route)
  await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })
}

/** Picks a Bikram Sambat day in the date field labelled `label`. */
async function pickBs(scope: Locator, label: string, y: number, m: number, d: number): Promise<void> {
  await scope.getByLabel(label, { exact: true }).click()
  const picker = scope.page().getByRole('dialog', { name: /^Bikram Sambat calendar/ }).or(scope.page().locator('[aria-label^="Bikram Sambat calendar"]')).first()
  await picker.getByRole('combobox', { name: 'Year' }).selectOption(String(y))
  await picker.getByRole('combobox', { name: 'Month' }).selectOption(String(m))
  await picker.getByRole('button', { name: new RegExp(`^${d} \\S+ ${y}$`) }).click()
}

/** Writes only (the recorder never logs a GET), waited for until `count` have landed. */
async function settled(writes: Write[], count: number): Promise<Write[]> {
  await expect.poll(() => writes.length, { timeout: 10_000 }).toBeGreaterThanOrEqual(count)
  return writes
}

test.describe('year planner writes (S5-09)', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date(`${TODAY}T05:15:00Z`))
    await mockSchoolAtScale(page, 'TenantAdmin', { today: TODAY })
    await page.setViewportSize({ width: 1280, height: 900 })
  })

  test('adds a term with its exam week', async ({ page }) => {
    const writes = await servePlanner(page)
    await open(page, '/academics/setup/year')
    await page.getByRole('region', { name: 'Terms' }).getByRole('button', { name: 'Add term' }).click()
    const panel = page.getByRole('dialog', { name: /term/i })
    await panel.getByLabel(/^Name/).fill('Term 1')
    await pickBs(panel, 'Starts', 2083, 1, 1)
    await pickBs(panel, 'Ends', 2083, 4, 15)
    await pickBs(panel, 'From', 2083, 4, 5)
    await pickBs(panel, 'To', 2083, 4, 10)
    await panel.getByRole('button', { name: 'Save term' }).click()
    expect(await settled(writes, 1)).toEqual([
      {
        method: 'POST',
        path: `/schools/${SCHOOL}/academic-years/${Y83}/grading-periods`,
        body: { name: 'Term 1', termType: 'year', sequence: 1, startDate: bs(2083, 1, 1), endDate: bs(2083, 4, 15), examStartDate: bs(2083, 4, 5), examEndDate: bs(2083, 4, 10) },
      },
    ])
  })

  const dashain = { blockId: 'hol-dashain', blockName: 'Dashain break', blockDescriptor: 'religious_festival', startDate: bs(2083, 7, 1), endDate: bs(2083, 7, 10), childEventType: 'break', childDateCount: 10 }

  test('adds a staff day', async ({ page }) => {
    const writes = await servePlanner(page, { blocks: [dashain] })
    await open(page, '/academics/setup/year')
    await page.getByRole('region', { name: 'Holidays and breaks' }).getByRole('button', { name: 'Add', exact: true }).click()
    const add = page.getByRole('dialog').last()
    await add.getByLabel(/^Name/).fill("Teachers' day")
    await add.getByRole('radio', { name: 'Staff day' }).check()
    await pickBs(add, 'From', 2083, 5, 10)
    await add.getByRole('button', { name: 'Save', exact: true }).click()
    const [created] = await settled(writes, 1)
    expect(created.method).toBe('POST')
    expect(created.path).toBe('/calendar-blocks')
    expect(created.body).toEqual({
      schoolId: SCHOOL,
      academicYearId: Y83,
      blockName: "Teachers' day",
      blockDescriptor: 'other',
      startDate: bs(2083, 5, 10),
      endDate: bs(2083, 5, 10),
      childEventType: 'student_holiday',
    })
  })

  test('deletes a holiday', async ({ page }) => {
    const writes = await servePlanner(page, { blocks: [dashain] })
    await open(page, '/academics/setup/year')
    await page.getByRole('region', { name: 'Holidays and breaks' }).getByRole('button', { name: /^Dashain break/ }).click()
    const edit = page.getByRole('dialog', { name: 'Edit Dashain break' })
    await edit.getByRole('button', { name: 'Delete', exact: true }).click()
    await edit.getByRole('button', { name: 'Delete holiday' }).click()
    expect(await settled(writes, 1)).toEqual([{ method: 'DELETE', path: `/calendar-blocks/hol-dashain?schoolId=${SCHOOL}`, body: null }])
  })

  test('changes the school week while no year is open', async ({ page }) => {
    const writes = await servePlanner(page, { y83: 'planning' })
    await open(page, '/academics/setup/year')
    const week = page.getByRole('region', { name: 'School week' })
    await week.getByRole('button', { name: 'Change' }).click()
    const sheet = page.getByRole('dialog', { name: 'School week' })
    await sheet.getByRole('checkbox', { name: 'Friday' }).click()
    await sheet.getByRole('button', { name: 'Save', exact: true }).click()
    expect(await settled(writes, 1)).toEqual([{ method: 'PATCH', path: `/schools/${SCHOOL}/configuration`, body: { schoolDays: [0, 1, 2, 3, 4] } }])
  })

  test('opens 2084 with an override reason, then makes it current', async ({ page }) => {
    const status = `/schools/${SCHOOL}/academic-years/${Y84}/status`
    const writes = await servePlanner(page, {
      with2084: 'planning',
      answers: {
        [`PUT ${status}`]: (body) =>
          (body as { override?: boolean }).override
            ? { status: 200, body: { ...year(Y84, '2084', R84, 'active', false) } }
            : { status: 409, body: { statusCode: 409, message: '2084 cannot open before 2083 ends.' } },
      },
    })
    // Open is offered from 2084's first day (1 Baishakh 2084 = 14 Apr 2027).
    await page.clock.setFixedTime(new Date('2027-04-20T05:15:00Z'))
    await open(page, `/academics/setup/year?year=${Y84}`)
    await page.getByRole('button', { name: 'Open 2084…' }).click()
    const dialog = page.getByRole('dialog').last()
    await dialog.getByLabel(/^Type OPEN 2084 to confirm/).fill('OPEN 2084')
    await dialog.getByRole('button', { name: 'Open 2084', exact: true }).click()
    await dialog.getByRole('button', { name: 'Open anyway' }).click()
    await dialog.getByLabel(/^Why open it now\?/).fill('  Board approved the early start.  ')
    await dialog.getByRole('button', { name: 'Open anyway' }).click()

    const all = await settled(writes, 3)
    expect(all).toEqual([
      { method: 'PUT', path: status, body: { status: 'active' } },
      { method: 'PUT', path: status, body: { status: 'active', override: true, overrideReason: 'Board approved the early start.' } },
      { method: 'PUT', path: `/schools/${SCHOOL}/academic-years/${Y84}/set-current`, body: null },
    ])
  })

  test('makes an open year current on its own', async ({ page }) => {
    const writes = await servePlanner(page, { with2084: 'active' })
    await open(page, `/academics/setup/year?year=${Y84}`)
    await page.getByRole('button', { name: 'Make it the current year' }).click()
    expect(await settled(writes, 1)).toEqual([{ method: 'PUT', path: `/schools/${SCHOOL}/academic-years/${Y84}/set-current`, body: null }])
  })

  test('previews 2084 with a dry run, then creates it', async ({ page }) => {
    const rollover = `/schools/${SCHOOL}/academic-years/${Y83}/rollover`
    const plan = (dryRun: boolean) => ({
      dryRun,
      alreadyExists: false,
      calendarSystem: 'bikram_sambat',
      sourceYearId: Y83,
      targetYear: { action: 'create', ...(!dryRun && { yearId: Y84 }), name: '2084', shortName: '2084', startDate: R84.start, endDate: R84.end, status: 'planning', isCurrent: false, calendarType: 'quarter', rolledOverFromYearId: Y83, clamped: false, monthEndPreserved: true },
      terms: [],
      schoolWeek: { schoolDays: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'], action: 'carry_forward' },
      bellSchedules: [],
      summary: { yearCreated: !dryRun, termsCreated: 0, termsExisting: 0, bellSchedulesCreated: 0, bellSchedulesCarriedForward: 0 },
    })
    const writes = await servePlanner(page, { answers: { [`POST ${rollover}`]: (body) => ({ status: 200, body: plan(!!(body as { dryRun?: boolean }).dryRun) }) } })
    await open(page, '/academics/setup/year')
    await page.getByRole('button', { name: 'Start 2084' }).first().click()
    const dialog = page.getByRole('dialog').last()
    await settled(writes, 1)
    await dialog.getByRole('button', { name: 'Start 2084' }).click()

    const all = await settled(writes, 2)
    const body = { name: '2084', shortName: '2084', calendarSystem: 'bikram_sambat', copyBellSchedules: true }
    expect(all.slice(0, 2)).toEqual([
      { method: 'POST', path: rollover, body: { dryRun: true, ...body } },
      { method: 'POST', path: rollover, body },
    ])
  })

  test('adds a bell set from the exam-day preset', async ({ page }) => {
    const writes = await servePlanner(page)
    await open(page, '/academics/setup/periods')
    await page.getByRole('button', { name: 'Add bell set' }).first().click()
    const panel = page.getByRole('dialog', { name: 'Add bell set' })
    await panel.getByRole('button', { name: 'Exam day' }).click()
    await panel.getByLabel(/^Name/).fill('  Board exams ')
    await panel.getByRole('button', { name: 'Save bell set' }).click()
    expect(await settled(writes, 1)).toEqual([
      { method: 'POST', path: `/schools/${SCHOOL}/bell-schedules/preset`, body: { type: 'exam_day', effectiveDate: TODAY, isDefault: true, bellScheduleName: 'Board exams' } }, // a school's first bell set is its default
    ])
  })

  test('adds a class period to a set', async ({ page }) => {
    const p = (n: number, start: string, end: string) => ({
      periodId: `p-${n}`, schoolId: SCHOOL, tenantId: 'tenant-e2e', classPeriodName: `Period ${n}`, startTime: start, endTime: end, durationMinutes: 45,
      sortOrder: n, periodType: 'instructional', periodSet: 'Upper', isAcademic: true, createdAt: '2026-04-14T00:00:00Z', updatedAt: '2026-04-14T00:00:00Z',
    })
    const writes = await servePlanner(page, { classPeriods: [p(1, '10:00', '10:45'), p(2, '10:45', '11:30')] })
    await open(page, '/academics/setup/periods')
    await page.getByRole('button', { name: 'Add period' }).first().click()
    const panel = page.getByRole('dialog', { name: 'Add period' })
    await panel.getByLabel(/^Name/).fill('Period 3')
    await panel.getByLabel(/^Starts/).fill('11:30')
    await panel.getByLabel(/^Ends/).fill('12:15')
    await panel.getByRole('button', { name: 'Save period' }).click()
    const [created] = await settled(writes, 1)
    expect(created).toEqual({
      method: 'POST',
      path: `/schools/${SCHOOL}/class-periods`,
      body: { classPeriodName: 'Period 3', startTime: '11:30', endTime: '12:15', sortOrder: 2, periodType: 'instructional', isAcademic: true, periodSet: 'Upper' },
    })
  })
})
