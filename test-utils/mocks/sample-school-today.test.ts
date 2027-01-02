// @vitest-environment node
// The leaders' Today states on the sample school: what each state's handlers change, and nothing else.
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { attendanceToday } from '@edforge/api-client/hooks'
import { SAMPLE } from '../fixtures/sample-school'
import { sampleSchoolHandlers } from './sample-school'
import { sampleScenarios } from './sample-school-scenarios'

const S = SAMPLE.school.id
const TODAY = SAMPLE.now.date

function world(state?: string) {
  const handlers = [...(state ? sampleScenarios[`shell-today-today:${state}`] : []), ...sampleSchoolHandlers({ persona: 'principal', drawn: true })]
  return async (path: string) => {
    const res = await getResponse(handlers, new Request(`http://localhost${path}`), { baseUrl: 'http://localhost' })
    if (!res) throw new Error(`The sample school does not answer ${path}`)
    return { status: res.status, body: await res.json() }
  }
}

describe("the leaders' Today states", () => {
  it('empty: every student is marked, no leave waits, no exam paper is left to write', async () => {
    const ask = world('empty')
    const overview = (await ask(`/api/academics/attendance/overview?schoolId=${S}&date=${TODAY}`)).body
    const a = attendanceToday(overview)
    expect(a.notMarked).toEqual({ state: 'known', value: 0 })
    expect(overview.todaySummary.totalRecorded).toBe(SAMPLE.counts.students)
    // Every class that has met is marked; one that first meets later today isn't yet.
    const periods = (await ask(`/api/academics/sections?schoolId=${S}&view=timetable&date=${TODAY}`)).body.periods as { sectionId: string; startTime: string }[]
    const begun = new Set(periods.filter((p) => p.startTime <= '10:48').map((p) => p.sectionId))
    const later = periods.map((p) => p.sectionId).filter((id) => !begun.has(id))
    const unmarked = (await ask(`/api/academics/sections/summary?schoolId=${S}&date=${TODAY}`)).body.items.filter((c: { attendance: { state: string } }) => c.attendance.state !== 'complete')
    expect(unmarked.every((c: { sectionId: string }) => later.includes(c.sectionId))).toBe(true)
    expect((await ask(`/api/schools/${S}/leave?from=${TODAY}&to=${TODAY}&status=pending`)).body.items).toEqual([])
    expect((await ask(`/api/schools/${S}/leave?from=${TODAY}&to=${TODAY}&status=approved`)).body.items).toHaveLength(3)
    expect((await ask(`/api/academics/sections?schoolId=${S}&view=attention`)).body.items).toEqual([])
    expect((await ask(`/api/academics/sections?schoolId=${S}&view=timetable&date=${TODAY}`)).body.periods.length).toBeGreaterThan(0)
  })

  it("error: today's payments and the staff summary fail; the week's money and the staff's marks still answer", async () => {
    const ask = world('error')
    expect((await ask('/api/staff/summary')).status).toBe(500)
    expect((await ask(`/api/schools/${S}/staff-attendance?from=${TODAY}&to=${TODAY}`)).status).toBe(200)
    expect((await ask(`/api/finance/schools/${S}/payments/summary?from=${TODAY}&to=${TODAY}`)).status).toBe(500)
    expect((await ask(`/api/finance/schools/${S}/payments/summary?from=2027-02-07&to=${TODAY}`)).status).toBe(200)
  })
})

describe("Today's absent figure", () => {
  it('is the number of students the Absent today list names', async () => {
    const ask = world()
    const overview = (await ask(`/api/academics/attendance/overview?schoolId=${S}&date=${TODAY}`)).body
    const list = (await ask(`/api/academics/attendance?schoolId=${S}&date=${TODAY}&status=absent`)).body.items as { studentId: string }[]
    expect(new Set(list.map((a) => a.studentId)).size).toBe(overview.todaySummary.absent)
    expect(list).toHaveLength(overview.todaySummary.absent)
  })
})

describe("the shell's Today drawing", () => {
  it.each(['principal', 'teacher'])('has no family leave request waiting for the %s, and the rest of the inbox as it was', async (persona) => {
    const read = async (studentLeave: boolean) => {
      const res = await getResponse(sampleSchoolHandlers({ persona, drawn: true, studentLeave }), new Request('http://localhost/api/academics/approvals/inbox'), { baseUrl: 'http://localhost' })
      return (await res!.json()) as { total: number; items: Array<{ kind: string }>; counts: Record<string, number> }
    }
    const all = await read(true)
    const without = await read(false)
    const theirs = all.items.filter((i) => i.kind !== 'student_leave')
    expect(all.items.length).toBeGreaterThan(theirs.length)
    expect([without.items, without.total, without.counts.student_leave]).toEqual([theirs, theirs.length, 0])
  })
})
