import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import { seed } from './seed-core.mjs'
// @ts-expect-error plain ESM script without types
import { seedWide } from './seed-wide-core.mjs'
// @ts-expect-error plain ESM script without types
import { paymentPlan, staff, wideStudents } from './seed-wide-data.mjs'
// @ts-expect-error plain ESM script without types
import { MARK, students } from './seed-data.mjs'
// @ts-expect-error plain ESM script without types
import { PERSONAS, personaEmail } from './lib.mjs'

const bundle = { generation: 'g1' }
const today = '2026-12-24'

function fakeApi({ sinks = 200 } = {}) {
  const writes: { persona: string; method: string; path: string; body: any; headers?: Record<string, string> }[] = []
  const emails = Object.keys(PERSONAS).map((p) => ({ userId: `u-${p}`, email: personaEmail(p, 'g1') }))
  const seated = () => writes.flatMap((w, i) => (w.path === '/academics/students' ? [{ studentId: `s-${i + 1}`, enrolledAt: `${today}T08:00:00Z` }] : []))
  const call = async (persona: string, method: string, path: string, body?: any, headers?: Record<string, string>) => {
    if (method !== 'GET') {
      writes.push({ persona, method, path, body, headers })
      return { status: 201, body: { studentId: `s-${writes.length}`, sectionId: `c-${writes.length}`, leaveId: `l-${writes.length}`, status: 'pending', version: 1, id: `f-${writes.length}`, grandTotal: 5000, amountDue: 5000 } }
    }
    const [route] = path.split('?')
    if (route.endsWith('/test-sink')) return { status: sinks, body: { items: [] } }
    if (route === '/schools') return { status: 200, body: { items: [{ schoolCode: 'DPPSW', schoolId: 'seed' }, { schoolCode: 'QASARAS', schoolId: 'home' }] } }
    if (route.endsWith('/academic-years')) return { status: 200, body: { items: [{ yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-15' }] } }
    if (route === '/users') return { status: 200, body: { items: emails } }
    if (route === '/schools/home/staff') return { status: 200, body: { items: [{ staffId: 't1', email: personaEmail('teacher', 'g1') }] } }
    if (route === '/schools/seed/staff') return { status: 200, body: { items: [{ staffId: 't2', role: 'teacher', email: 'other@example.com' }] } }
    if (route === '/academics/courses') return { status: 200, body: { items: [{ courseId: 'a', gradeLevels: ['06'] }, { courseId: 'b', gradeLevels: ['9'] }] } }
    if (route.endsWith('/enrollment')) return { status: 404 }
    if (route.endsWith('/calendar-dates')) return { status: 200, body: { items: ['2026-12-20', today].map((date) => ({ date, isInstructionalDay: true })) } }
    if (route.startsWith('/academics/sections/') && route.endsWith('/students')) return { status: 200, body: { students: path.includes('date=') ? [] : seated() } }
    if (route.startsWith('/academics/students/')) return { status: 200, body: { guardians: [] } }
    return { status: 200, body: { items: [] } }
  }
  return { call, writes }
}

describe('test school seed', () => {
  it('writes nothing on a dry run', async () => {
    const api = fakeApi({ sinks: 404 })
    const report = await seed({ call: api.call, bundle, today })
    expect(api.writes).toEqual([])
    expect(report.planned.length).toBeGreaterThan(40)
    expect(report.failed).toEqual([])
  })

  it('refuses to write while a test sink is off', async () => {
    const api = fakeApi({ sinks: 404 })
    await expect(seed({ call: api.call, bundle, today, apply: true })).rejects.toThrow(/test sink/)
    expect(api.writes).toEqual([])
  })

  it('writes only to the seed school, creates no account, and marks every student', async () => {
    const api = fakeApi()
    await seed({ call: api.call, bundle, today, apply: true })
    const posted = api.writes.filter((w) => w.path === '/academics/students')
    expect(posted).toHaveLength(students().length)
    expect(posted.every((w) => w.body.schoolId === 'seed' && w.body.studentNumber.startsWith(MARK))).toBe(true)
    expect(api.writes.filter((w) => w.path.includes('home'))).toEqual([])
    expect(api.writes.filter((w) => /^\/users(\?|$|\/(student|parent)-accounts)/.test(w.path))).toEqual([])
    const fee = api.writes.find((w) => w.path === '/finance/schools/seed/fee-structures')
    expect(fee?.body).toMatchObject({ assignmentMode: 'opt_in', autoApplyOnEnrollment: false, frequency: 'one_time' })
    const assigned = api.writes.findIndex((w) => w.path.endsWith('/assignments/bulk'))
    expect(api.writes[assigned]?.body.studentIds).toHaveLength(4)
    const bills = api.writes.map((w, i) => (w.path === '/finance/schools/seed/invoices' ? i : -1)).filter((i) => i >= 0)
    expect(bills).toHaveLength(4)
    expect(bills.every((i) => i > assigned)).toBe(true)
    for (const i of bills) expect(api.writes[i].headers?.['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    const keys = api.writes.filter((w) => w.path.endsWith('/payments/manual')).map((w) => w.body.idempotencyKey)
    expect(keys).toHaveLength(2)
    expect(api.writes.filter((w) => w.path.endsWith('/payments/manual')).map((w) => w.body.amount)).toEqual([5000, 2000])
    for (const key of keys) expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('counts a bulk save that kept no rows as a failure', async () => {
    const api = fakeApi()
  const call = async (persona: string, method: string, path: string, body?: any, headers?: Record<string, string>) =>
      path === '/academics/section-attendance/bulk' ? { status: 201, body: { created: 0, errors: [{ studentId: 's', error: 'ATTENDANCE_WRITE_FAILED' }] } } : api.call(persona, method, path, body, headers)
    const report = await seed({ call, bundle, today, apply: true })
    expect(report.failed[0]).toMatch(/^attendance .+: 1 rows not saved \(ATTENDANCE_WRITE_FAILED\)$/)
    expect(report.made.filter((w: string) => w.startsWith('attendance'))).toEqual([])
  })

  it('with history, corrects each begin date before marking past days, and leaves a failed one at its seat date', async () => {
    for (const status of [200, 404]) {
      const api = fakeApi()
      const call = async (persona: string, method: string, path: string, body?: any, headers?: Record<string, string>) =>
        method === 'PATCH' && status !== 200 ? { status, body: {} } : api.call(persona, method, path, body, headers)
      const report = await seed({ call, bundle, today, apply: true, history: true })
      const marks = api.writes.filter((w) => w.path === '/academics/section-attendance/bulk')
      expect(marks.some((w) => w.body.date < today)).toBe(status === 200)
      expect(report.failed.some((line: string) => line.startsWith('begin date'))).toBe(status !== 200)
    }
  })

  it('marks no day before a student was seated', async () => {
    const api = fakeApi()
    await seed({ call: api.call, bundle, today, apply: true })
    const marks = api.writes.filter((w) => w.path === '/academics/section-attendance/bulk')
    expect(marks.length).toBeGreaterThan(0)
    expect(marks.every((w) => w.body.date === today)).toBe(true)
  })

  it('treats a refused mark as a failure, and only a duplicate as already made', async () => {
    for (const [code, failed] of [['ATTENDANCE_STUDENT_NOT_ON_ROSTER', true], ['SECTION_STUDENT_ALREADY_ENROLLED', false]] as const) {
      const api = fakeApi()
      const call = async (persona: string, method: string, path: string, body?: any, headers?: Record<string, string>) =>
        path === '/academics/section-attendance/bulk' ? { status: 409, body: { code } } : api.call(persona, method, path, body, headers)
      const report = await seed({ call, bundle, today, apply: true })
      expect(report.failed.some((w: string) => w.includes(code))).toBe(failed)
    }
  })

  it('uses only reserved contact details', () => {
    for (const g of students().flatMap((s: any) => s.guardians)) {
      expect(g.email).toMatch(/^success\+edf-seed-.+@simulator\.amazonses\.com$/)
      if (g.phone) expect(g.phone).toMatch(/^\+197055501\d\d$/)
    }
  })

})

describe('test school seed, wider round', () => {
  it('writes nothing on a dry run and refuses while a sink is off', async () => {
    const api = fakeApi({ sinks: 404 })
    const report = await seedWide({ call: api.call, bundle, today })
    expect(report.planned.length).toBeGreaterThan(100)
    await expect(seedWide({ call: api.call, bundle, today, apply: true })).rejects.toThrow(/test sink/)
    expect(api.writes).toEqual([])
  })

  it('creates no account and keeps to the seed school', async () => {
    const api = fakeApi()
    await seedWide({ call: api.call, bundle, today, apply: true })
    expect(api.writes.filter((w) => /^\/users|with-user|\/account$/.test(w.path))).toEqual([])
    expect(api.writes.filter((w) => w.path.includes('home'))).toEqual([])
    expect(api.writes.filter((w) => w.path === '/staff').every((w) => w.body.primarySchoolId === 'seed' && !w.body.userId)).toBe(true)
    expect(api.writes.filter((w) => w.path === '/academics/students')).toHaveLength(wideStudents().length)
  })

  it('uses unique numbers, reserved contacts and a mix of payments', () => {
    const students = wideStudents()
    expect(new Set(students.map((s: any) => s.studentNumber)).size).toBe(60)
    for (const email of [...staff().map((s: any) => s.email), ...students.map((s: any) => s.guardians[0].email)]) expect(email).toMatch(/@simulator\.amazonses\.com$/)
    const shares = students.map((s: any) => paymentPlan(s.index).share)
    expect([1, 0.5, 0].map((v) => shares.filter((x: number) => x === v).length)).toEqual([36, 12, 12])
  })
})
