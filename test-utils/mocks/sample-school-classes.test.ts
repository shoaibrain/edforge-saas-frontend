// @vitest-environment node
// Classes and Take attendance for Grade 8 B: what each drawn state is served, in the published shapes, at the moment the design draws it.
import { sectionAttendanceListResponseSchema, sectionResponseSchema, sectionRosterResponseSchema, staffMessageSendSchema } from '@aibrains/shared-types'
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { SAMPLE, classByKey } from '../fixtures/sample-school'
import { at } from '../fixtures/sample-school/day'
import { sampleRoute } from '../../e2e/fixtures/sample-school'
import { reviewScenario } from '../../e2e/fixtures/review-school'
import { sampleDay } from '../../scripts/design-parity/common'
import map from '../../scripts/design-parity/map.json'
import { sampleSchoolHandlers } from './sample-school'
import { sampleScenarios } from './sample-school-scenarios'

const S = SAMPLE.school.id
const A = '/api/academics'
const TODAY = SAMPLE.now.date
const ROLL = 'academics-classes-rollcall'
const CLASSES = 'academics-classes-list'
const section = sampleRoute(ROLL, '$sectionId')

/** What a capture of the state asks: its own handlers first, then the school. */
function capture(screen: string, state: string, persona = 'admin') {
  const handlers = [...sampleScenarios[`${screen}:${state}`], ...sampleSchoolHandlers({ persona, drawn: true, now: sampleDay(screen, state, persona) })]
  return async (path: string, body?: object) => {
    const res = await getResponse(handlers, new Request(`http://localhost${path}`, body && { method: 'POST', body: JSON.stringify(body) }), { baseUrl: 'http://localhost' })
    if (!res) throw new Error(`Not answered: ${path}`)
    return res
  }
}
const waits = (answer: Promise<unknown>) => Promise.race([answer.then(() => 'answered'), new Promise((ok) => setTimeout(() => ok('waiting'), 50))])
const roll = async (state: string, date = TODAY) => sectionAttendanceListResponseSchema.parse(await (await capture(ROLL, state)(`${A}/section-attendance?sectionId=${section}&schoolId=${S}&date=${date}`)).json()).items
const list = (state: string) => capture(ROLL, state)(`${A}/sections/${section}/students?schoolId=${S}`)
const classes = (state: string) => capture(CLASSES, state)(`${A}/sections?schoolId=${S}`)

it.each([ROLL, CLASSES])('%s: no drawn state falls back to the first design’s school', (screen) => {
  const states = Object.entries(map.screens).filter(([id]) => id === screen || id.startsWith(`${screen}--`)).map(([, s]) => s.state)
  expect(states).toContain('offline')
  for (const state of states) expect(reviewScenario(`${screen}:${state}`), state).toEqual(sampleScenarios[`${screen}:${state}`])
})

describe('Take attendance, Grade 8 B', () => {
  it.each(['default', 'period', 'saved', 'empty', 'offline', 'loading', 'error', 'no-access', 'notes', 'saving', 'save-error', 'cancel-ask', 'reason', 'changing'])('%s: the class itself is served, so the page can name it', async (state) => {
    expect(sectionResponseSchema.parse(await (await capture(ROLL, state)(`${A}/sections/${section}?schoolId=${S}`)).json()).sectionName).toBe('Grade 8 B')
  })

  it('saved: the roll saved at 9:41 AM, Zoe Morris and Simon Myers absent and Owen Wright late at 9:36 AM', async () => {
    const marks = await roll('saved')
    expect(marks.filter((m) => m.status !== 'present').map((m) => [m.studentName, m.status, m.checkInTime])).toEqual([['Zoe Morris', 'absent', undefined], ['Owen Wright', 'late', '09:36'], ['Simon Myers', 'absent', undefined]])
    expect(new Set(marks.map((m) => m.updatedAt))).toEqual(new Set([at(TODAY, '09:41')]))
    expect(marks).toHaveLength(17)
  })

  it('empty: no students and no marks', async () => {
    expect(sectionRosterResponseSchema.parse(await (await list('empty')).json())).toMatchObject({ students: [], totalCount: 0 })
    expect(await roll('empty')).toEqual([])
  })

  it('error, no access and loading: the class list fails, is refused, or is still coming', async () => {
    expect((await list('error')).status).toBe(500)
    expect((await list('no-access')).status).toBe(403)
    expect(await waits(list('loading'))).toBe('waiting')
  })

  it('offline: both reads answer; the capture then cuts the network', async () => {
    expect(sectionRosterResponseSchema.parse(await (await list('offline')).json()).totalCount).toBe(17)
    expect(await roll('offline')).toHaveLength(16)
  })

  it('before the 9:41 AM save nothing is marked, and the save waits or fails', async () => {
    const save = (state: string) => capture(ROLL, state)(`${A}/section-attendance/bulk`, {})
    for (const state of ['cancel-ask', 'saving', 'save-error']) {
      expect(await roll(state)).toEqual([])
      expect(sampleDay(ROLL, state)).toBe(at(TODAY, '09:36'))
    }
    expect(await waits(save('saving'))).toBe('waiting')
    expect((await save('save-error')).status).toBe(500)
  })

  it('notes: Naomi Thompson was absent yesterday; today is the school’s own', async () => {
    expect((await roll('notes', '2027-02-09')).filter((m) => m.status === 'absent').map((m) => m.studentName)).toEqual(['Naomi Thompson'])
    expect(await roll('notes')).toHaveLength(16)
    expect(await roll('default', '2027-02-09')).toEqual([])
  })
})

describe('Classes', () => {
  it('is read at 10:20 AM, at 10:48 AM once the late classes are asked for, and a teacher’s cards at 10:48 AM', () => {
    for (const persona of ['admin', 'principal', 'vice-principal', 'counselor']) expect(sampleDay(CLASSES, 'default', persona)).toBe(at(TODAY, '10:20'))
    for (const state of ['not-marked', 'reminded']) expect(sampleDay(CLASSES, state, 'admin') ?? SAMPLE.now.iso).toBe(at(TODAY, '10:48'))
    expect(sampleDay(CLASSES, 'default', 'teacher')).toBe(at(TODAY, '10:48'))
    expect(sampleDay(CLASSES, 'offline', 'admin')).toBe(at(TODAY, '10:20'))
  })

  it('empty, error, no access and loading', async () => {
    expect(await (await classes('empty')).json()).toMatchObject({ items: [], hasMore: false })
    expect((await classes('error')).status).toBe(500)
    expect((await classes('no-access')).status).toBe(403)
    expect(await waits(classes('loading'))).toBe('waiting')
  })

  it('reminded: each class answers for itself, and one with no homeroom teacher reaches nobody', async () => {
    const ask = capture(CLASSES, 'reminded')
    const late = classByKey('7A')
    const none = classByKey('12B')
    const remind = async (sectionId: string) => staffMessageSendSchema.parse(await (await ask('/api/messages/staff', { schoolId: S, sectionIds: [sectionId], subject: 'Attendance', body: 'Not marked yet', reminder: { reason: 'attendance_not_marked', date: TODAY } })).json())
    expect(await remind(late.id)).toMatchObject({ counts: { delivered: 1 }, recipients: [{ staffId: late.homeroomStaffId, status: 'delivered' }], sectionsWithoutStaff: [] })
    expect(await remind(none.id)).toMatchObject({ counts: { delivered: 0 }, recipients: [], sectionsWithoutStaff: [none.id] })
    const { results } = await (await ask(`${A}/approvals/nudges?schoolId=${S}`, { reason: 'attendance_not_taken', sectionIds: [late.id], date: TODAY })).json()
    expect(results).toEqual([{ sectionId: late.id, status: 'queued', date: TODAY, teacherId: late.homeroomStaffId }])
  })
})

describe('the class list a teacher is served', () => {
  const list = async (persona: string) => {
    const req = new Request(`http://localhost${A}/sections?schoolId=${S}`)
    const res = await getResponse(sampleSchoolHandlers({ persona }), req, { baseUrl: 'http://localhost' })
    return ((await res!.json()) as { items: { primaryTeacherId?: string }[] }).items
  }

  it('is their own classes only, as the server gives it; a leader gets every class', async () => {
    const [mine, all] = [await list('teacher'), await list('principal')]
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.length).toBeLessThan(all.length)
    expect(new Set(mine.map((s) => s.primaryTeacherId)).size).toBe(1)
  })
})
