import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { Script } from 'node:vm'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import * as spec from './spec.mjs'
// @ts-expect-error plain ESM script without types
import { createSeed, tenantIdHash } from './run.mjs'

type Call = { method: string; path: string; body?: unknown }

function fakeApi(tenantId: string, extra: Array<[RegExp, unknown]> = []) {
  const calls: Call[] = []
  const periods = ['Day shift', 'Morning shift'].flatMap((set, s) =>
    Array.from({ length: 8 }, (_, i) => ({ periodId: `p-${s}-${i}`, periodSet: set, periodType: 'instructional', startTime: `${String(6 + s * 5 + i).padStart(2, '0')}:00` })),
  )
  const routes: Array<[RegExp, unknown]> = [
    ...extra,
    [/^\/users\/me$/, { tenantId, tenantName: 'dev-pabson-primary' }],
    [/^\/schools$/, { items: [{ schoolId: 's1', schoolCode: 'QASARAS' }] }],
    [/academic-years$/, { items: [{ yearId: 'y1', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] }],
    [/class-periods/, { items: periods }],
    [/grading-periods/, { items: [] }],
  ]
  const api = async (method: string, path: string, body?: unknown) => {
    calls.push({ method, path, body })
    const hit = routes.find(([re]) => re.test(path.split('?')[0]))
    return { status: 200, body: hit ? hit[1] : { items: [] } }
  }
  return { api, calls }
}

describe('seed spec', () => {
  it('is deterministic and never produces a real-looking contact', () => {
    const a = spec.homeroomStudents('4', '4A', 18, 2017)
    expect(spec.homeroomStudents('4', '4A', 18, 2017)).toEqual(a)
    expect(new Set(a.map((s: { studentNumber: string }) => s.studentNumber)).size).toBe(18)
    for (const s of a) {
      expect(s.studentNumber).toMatch(/^SEED83-4A-\d{2}$/)
      expect(s.studentNumber.length).toBeLessThanOrEqual(20)
      expect(s.guardians[0].phone).toMatch(/^9700\d{6}$/)
      expect(s.guardians[0].email).toMatch(/@example\.com$/)
      expect(s.dateOfBirth).toMatch(/^2017-\d{2}-\d{2}$/)
    }
  })

  it('plans clash-free slots: a busy teacher is skipped, a full room gets none', () => {
    const busy = new Map([['t1', new Set(['p1'])]])
    expect(spec.planSlot({ periods: ['p1', 'p2'], roomBusy: new Set(), candidates: ['t1'], busy })).toEqual({ teacher: 't1', period: 'p2' })
    expect(spec.planSlot({ periods: ['p1'], roomBusy: new Set(), candidates: ['t1'], busy })).toEqual({ teacher: null, period: 'p1' })
    expect(spec.planSlot({ periods: ['p1'], roomBusy: new Set(['p1']), candidates: [], busy })).toBeNull()
  })

  it('keeps scores in range and ids uuid-shaped', () => {
    for (let i = 0; i < 200; i++) {
      const v = spec.examScore(`s${i}`, 'MTH48', 't1')
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(100)
    }
    expect(spec.stableUuid('x')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(spec.stableUuid('x')).toBe(spec.stableUuid('x'))
  })
})

describe('seed runner', () => {
  it('refuses a tenant that is not the pinned test tenant, before any write', async () => {
    const { api, calls } = fakeApi('some-other-tenant')
    await expect(createSeed({ api, dryRun: false }).run()).rejects.toThrow(/not the test tenant/)
    expect(calls.every((c) => c.method === 'GET')).toBe(true)
  })

  it('a dry run reads only and plans every layer', async () => {
    const { api, calls } = fakeApi('t-1')
    const seed = createSeed({ api, dryRun: true, allowedHash: await tenantIdHash('t-1') })
    const stats = await seed.run(['rooms', 'courses', 'sections', 'students', 'fees'])
    expect(calls.every((c) => c.method === 'GET')).toBe(true)
    expect(stats['plan:room']).toBe(15)
    expect(stats['plan:section']).toBeGreaterThan(60)
    expect(stats['plan:student']).toBe(15 * 18 - (8 + 8 + 12 + 12 + 10))
    expect(stats['plan:fee-structure']).toBe(11)
  })

  it('moves the persona classes from a retired Agent Teacher to the newest one', async () => {
    const teacher = (staffId: string, createdAt: string) => ({ staffId, firstName: 'Agent', lastSurname: 'Teacher', createdAt })
    const { api } = fakeApi('t-1', [
      [/\/staff$/, { items: [teacher('old', '2026-12-01'), teacher('new', '2026-12-13')] }],
      [/^\/academics\/sections$/, { items: [
        { sectionId: 'a', sectionNumber: '4A', courseCode: 'MTH48', primaryTeacherId: 'old', meetings: [] },
        { sectionId: 'b', sectionNumber: '5A', courseCode: 'MTH48', primaryTeacherId: 'new', meetings: [] },
      ] }],
    ])
    const seed = createSeed({ api, dryRun: true, allowedHash: await tenantIdHash('t-1') })
    await seed.run(['sections'])
    expect(seed.stats['plan:section-teacher']).toBe(1)
    expect(seed.ctx.sections.find((s: { sectionId: string }) => s.sectionId === 'a').primaryTeacherId).toBe('new')
  })

  it('the page snippet compiles as a page script', () => {
    const out = execFileSync('node', [resolve(__dirname, 'page-snippet.mjs')], { encoding: 'utf8' })
    expect(() => new Script(out)).not.toThrow()
    expect(out).not.toMatch(/^\s*(import|export)\s/m)
  })
})
