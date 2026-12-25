/**
 * Enter scores, saving: what is sent for a score, what stays when a save is refused or the line drops.
 * Score reads and writes go to a small in-test server that keeps what it was sent; the rest is the
 * sample school (Science, Grade 10 A: theory in for ten students, none for the last seven).
 *
 * With `acadScoreSheets` on (VITE_ACAD_UI_FLAG_OVERRIDES='{"acadScoreSheets":"all"}', non-production
 * builds only) a change also names the version it read, and each scorer of a split paper types only
 * their own part. The two-scorer test needs that and is left out of a run without it.
 */
import type { Page, Route } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockShellApi } from '../../fixtures/network'
import { seedRoleSession } from '../../fixtures/roles'
import { mockSampleSchool, sampleRoute } from '../../fixtures/sample-school'
import { classByKey, enrollmentDto, studentsOf } from '../../../test-utils/fixtures/sample-school'
import { UNIT_TEST, unitSheets } from '../../../test-utils/fixtures/sample-school/exam-sheets'
import { SCIENCE_PAPER, SCIENCE_SCORES } from '../../../test-utils/fixtures/sample-school/scores'

const SHEETS = /"acadScoreSheets"\s*:\s*"all"/.test(process.env.VITE_ACAD_UI_FLAG_OVERRIDES ?? '')
const URL_OF_PAGE = () => sampleRoute('academics-classes-marks', '/academics/classrooms/$sectionId/marks')
const STUDENTS = studentsOf(classByKey('10A')).map((s) => ({ id: enrollmentDto(s).enrollmentId, name: s.name }))
/** Has no score yet, and has one. */
const NEW = STUDENTS[11]!
const SAVED = STUDENTS[0]!
const savedRow = SCIENCE_SCORES.find((s) => s.enrollmentId === SAVED.id)!

type Row = (typeof SCIENCE_SCORES)[number] & { notTaking?: boolean }
interface Sent {
  method: string
  path: string
  query: Record<string, string>
  body: any
}
/** 'refuse' answers 409; 'down' drops every score request; 'lost' saves the write, then drops the answer and the line. */
interface Server {
  rows: Map<string, Row>
  sent: Sent[]
  mode: 'ok' | 'refuse' | 'down' | 'lost'
}
const server = (): Server => ({ rows: new Map(SCIENCE_SCORES.map((r) => [r.enrollmentId, { ...r }])), sent: [], mode: 'ok' })

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const total = (parts: Record<string, number> | undefined, raw: number) => (parts ? Object.values(parts).reduce((a, b) => a + b, 0) : raw)

async function serveScores(page: Page, s: Server) {
  await page.route(/\/api\/academics\/exams\/[^/]+\/scores(\/[^?]*)?(\?|$)/, async (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const method = req.method()
    if (s.mode === 'down') return route.abort('internetdisconnected')
    if (method === 'GET') return route.fulfill(json({ items: [...s.rows.values()], hasMore: false }))

    const body = req.postDataJSON()
    s.sent.push({ method, path: url.pathname.replace(/^.*\/scores/, 'scores'), query: Object.fromEntries(url.searchParams), body })
    if (s.mode === 'refuse') return route.fulfill(json({ message: 'Refused' }, 409))

    const now = new Date('2027-02-10T17:50:00.000Z').toISOString()
    let failed = 0
    if (method === 'POST') {
      for (const c of body.scores) {
        if (s.rows.has(c.enrollmentId)) {
          failed += 1
          continue
        }
        s.rows.set(c.enrollmentId, { ...savedRow, examScoreId: `new-${c.enrollmentId}`, enrollmentId: c.enrollmentId, examCourseId: c.examCourseId, rawScore: c.rawScore, componentScores: c.componentScores, notTaking: c.notTaking, version: 1, updatedAt: now })
      }
    } else {
      const row = [...s.rows.values()].find((r) => url.pathname.endsWith(`/${r.examScoreId}`))
      const expected = body?.expectedVersion ?? Number(url.searchParams.get('expectedVersion') ?? 0)
      if (!row || (expected && expected !== row.version)) return route.fulfill(json({ message: 'Changed since read' }, 409))
      if (method === 'DELETE') s.rows.delete(row.enrollmentId)
      else {
        const parts = body.componentScores ? { ...row.componentScores, ...body.componentScores } : row.componentScores
        s.rows.set(row.enrollmentId, { ...row, notTaking: body.notTaking ?? row.notTaking, componentScores: parts, rawScore: total(parts, body.rawScore ?? row.rawScore), version: row.version + 1, updatedAt: now })
      }
    }
    if (s.mode === 'lost') {
      s.mode = 'down'
      return route.abort('internetdisconnected')
    }
    if (method === 'DELETE') return route.fulfill({ status: 204 })
    return route.fulfill(json(method === 'POST' ? { totalFailed: failed, totalCreated: body.scores.length - failed, errors: [] } : {}))
  })
}

/** The paper's two sheets with `part` the only one this scorer may type, as the server answers a split paper. */
async function giveOnly(page: Page, persona: 'admin' | 'teacher', part: string) {
  await page.route(/\/api\/academics\/exams\/[^/]+\/score-sheets(\?|$)/, (route) =>
    route.fulfill(json({ examId: UNIT_TEST.examId, examStatus: UNIT_TEST.status, items: unitSheets(persona).filter((x) => x.examCourseId === SCIENCE_PAPER.examCourseId).map((x) => ({ ...x, allowed: x.part === part ? ['edit', 'submit'] : [] })) })),
  )
}

async function open(page: Page, persona: 'admin' | 'teacher', s: Server, part?: string) {
  await mockSampleSchool(page, { persona })
  if (part) await giveOnly(page, persona, part)
  await serveScores(page, s)
  await page.goto(URL_OF_PAGE())
  await expect(box(page, SAVED.id, part ?? 'theory')).toBeVisible({ timeout: 60_000 })
}

const box = (page: Page, id: string, part: string) => page.locator(`input[data-i="${id}"][data-p="${part}"]`)
async function type(page: Page, id: string, part: string, value: string) {
  await box(page, id, part).fill(value)
  await box(page, id, part).press('Enter')
}
const writes = (s: Server) => s.sent.map((w) => w.method)
/** Long enough for a second write to have gone, if one were going to. */
const settle = (page: Page) => page.waitForTimeout(1500)

test.describe('Enter scores, saving', () => {
  test('one scorer: a row goes once both parts are in, and a change names only that row', async ({ page }) => {
    const s = server()
    await open(page, 'admin', s)

    await type(page, NEW.id, 'theory', '61')
    await settle(page)
    expect(s.sent).toEqual([])
    await type(page, NEW.id, 'practical', '19')
    await expect.poll(() => s.sent.length).toBe(1)
    expect(s.sent[0]).toMatchObject({ method: 'POST', path: 'scores/bulk' })
    expect(s.sent[0]!.query.schoolId).toBeTruthy()
    expect(s.sent[0]!.body.correlationId).toBeTruthy()
    expect(s.sent[0]!.body.scores).toEqual([{ examCourseId: SCIENCE_PAPER.examCourseId, enrollmentId: NEW.id, rawScore: 80, componentScores: { theory: 61, practical: 19 } }])

    await type(page, SAVED.id, 'theory', '50')
    await expect.poll(() => s.sent.length).toBe(2)
    await settle(page)
    expect(writes(s)).toEqual(['POST', 'PATCH'])
    expect(s.sent[1]!.path).toBe(`scores/${savedRow.examScoreId}`)
    expect(s.sent[1]!.body).toMatchObject({ rawScore: 65, componentScores: { theory: 50, practical: 15 } })
    expect(s.sent[1]!.body.expectedVersion).toBe(SHEETS ? 1 : undefined)
  })

  test('two scorers: each saves their own part and neither writes over the other', async ({ page, browser, baseURL }) => {
    test.skip(!SHEETS, 'the server gives a scorer one part only with score sheets on')
    const s = server()

    // Claire Greene types theory; the sheets give them no practical box.
    await seedRoleSession(page, 'Teacher', { baseURL })
    await mockShellApi(page, 'Teacher')
    await open(page, 'teacher', s, 'theory')
    await expect(box(page, NEW.id, 'practical')).toHaveCount(0)

    // The practical's scorer, on their own device: only the practical is theirs.
    const other = await browser.newContext({ baseURL })
    const second = await other.newPage()
    await seedRoleSession(second, 'TenantAdmin', { baseURL })
    await mockShellApi(second, 'TenantAdmin')
    await open(second, 'admin', s, 'practical')

    await type(page, NEW.id, 'theory', '61')
    await expect.poll(() => s.sent.length).toBe(1)
    expect(s.sent[0]!.body.scores).toEqual([expect.objectContaining({ enrollmentId: NEW.id, componentScores: { theory: 61 } })])

    // The second page read before that row existed.
    await type(second, NEW.id, 'practical', '19')
    await expect.poll(() => s.rows.get(NEW.id)?.componentScores).toEqual({ theory: 61, practical: 19 })
    await settle(second)
    const last = s.sent.at(-1)!
    expect(last.method).toBe('PATCH')
    // The other part goes back as just read, under the version that read it, so it can't land over a newer one.
    expect(last.body.componentScores).toEqual({ theory: 61, practical: 19 })
    expect(last.body.expectedVersion).toBe(1)
    await other.close()
  })

  test('a student with no score: emptied rows are removed, Exempt is sent as not taking', async ({ page }) => {
    const s = server()
    await open(page, 'admin', s)

    await box(page, SAVED.id, 'theory').fill('')
    await box(page, SAVED.id, 'practical').fill('')
    await box(page, SAVED.id, 'practical').press('Enter')
    await expect.poll(() => writes(s)).toEqual(['DELETE'])
    expect(s.sent[0]!.path).toBe(`scores/${savedRow.examScoreId}`)
    expect(s.sent[0]!.query.expectedVersion).toBe(SHEETS ? '1' : undefined)

    await box(page, NEW.id, 'theory').click({ button: 'right' })
    await page.getByRole('menuitemradio', { name: /Exempt/ }).or(page.getByRole('menuitem', { name: /Exempt/ })).or(page.getByRole('option', { name: /Exempt/ })).first().click()
    await expect.poll(() => s.sent.length).toBe(2)
    await settle(page)
    expect(writes(s)).toEqual(['DELETE', 'POST'])
    expect(s.sent[1]!.body.scores).toEqual([{ examCourseId: SCIENCE_PAPER.examCourseId, enrollmentId: NEW.id, notTaking: true }])
  })

  test('a refused save: the typed score stays, is marked not saved, and goes again only when asked', async ({ page }) => {
    const s = server()
    await open(page, 'admin', s)
    s.mode = 'refuse'

    await type(page, SAVED.id, 'theory', '50')
    await expect(page.getByRole('button', { name: /try again|retry/i })).toBeVisible()
    await settle(page)
    expect(writes(s)).toEqual(['PATCH'])
    await expect(box(page, SAVED.id, 'theory')).toHaveValue('50')

    // A row kept from before goes once more when the page opens again; refused again, it waits.
    await page.reload()
    await expect(box(page, SAVED.id, 'theory')).toHaveValue('50', { timeout: 60_000 })
    const again = page.getByRole('button', { name: /try again|retry/i })
    await expect(again).toBeVisible()
    await settle(page)
    expect(writes(s)).toEqual(['PATCH', 'PATCH'])

    s.mode = 'ok'
    s.sent.length = 0
    await again.click()
    await expect.poll(() => s.rows.get(SAVED.id)?.componentScores?.theory).toBe(50)
    await settle(page)
    expect(writes(s)).toEqual(['PATCH'])
  })

  for (const kind of ['new', 'changed'] as const) {
    test(`the line drops before a ${kind} score arrives: nothing lost, sent once when it is back`, async ({ page }) => {
      const s = server()
      await open(page, 'admin', s)
      const student = kind === 'new' ? NEW : SAVED
      s.mode = 'down'

      if (kind === 'new') await type(page, student.id, 'practical', '15')
      await type(page, student.id, 'theory', '50')
      await expect(page.getByRole('button', { name: /try again|retry/i })).toBeVisible({ timeout: 30_000 })
      await expect(box(page, student.id, 'theory')).toHaveValue('50')

      s.mode = 'ok'
      await page.evaluate(() => window.dispatchEvent(new Event('online')))
      await expect.poll(() => s.rows.get(student.id)?.componentScores?.theory).toBe(50)
      await settle(page)
      expect(writes(s)).toEqual([kind === 'new' ? 'POST' : 'PATCH'])
      await expect(page.getByRole('button', { name: /try again|retry/i })).toHaveCount(0)
    })

    test(`the server saves a ${kind} score but its answer is lost: it is not sent twice`, async ({ page }) => {
      const s = server()
      await open(page, 'admin', s)
      const student = kind === 'new' ? NEW : SAVED
      s.mode = 'lost'

      if (kind === 'new') await type(page, student.id, 'practical', '15')
      await type(page, student.id, 'theory', '50')
      await expect(page.getByRole('button', { name: /try again|retry/i })).toBeVisible({ timeout: 30_000 })

      s.mode = 'ok'
      await page.evaluate(() => window.dispatchEvent(new Event('online')))
      await settle(page)
      await settle(page)
      expect(writes(s)).toEqual([kind === 'new' ? 'POST' : 'PATCH'])
      await expect(box(page, student.id, 'theory')).toHaveValue('50')
      await expect(page.getByRole('button', { name: /try again|retry/i })).toHaveCount(0)
    })
  }
})
