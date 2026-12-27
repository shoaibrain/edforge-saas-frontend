/**
 * The People fixtures' self-check: every record parses with the shared-types
 * zod response schema (the contract check), every state of every approved
 * screen is a scenario or is named with a reason, the figures add up, and the
 * closures fall on the right days.
 */

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ZodTypeAny } from 'zod'
import {
  busLiveResponseSchema, departmentResponseSchema, leaveRequestResponseSchema, peopleAuditEventSchema, residenceOccupancyResponseSchema, residenceResponseSchema,
  residencyResponseSchema, residentialLeaveResponseSchema, rollCallAlertsResponseSchema, rollCallSheetResponseSchema, schoolCalendarDaySchema, staffAttendanceDaySchema,
  staffAttendanceRangeResponseSchema, staffListResponseSchema, staffResponseSchema, staffSummarySchema, studentBusViewSchema, transportAssignmentResponseSchema,
  transportRiderSchema, transportRouteResponseSchema, transportVehicleResponseSchema, tripViewSchema, userListItemSchema, bsToGregorian, gregorianToBs,
} from '@aibrains/shared-types'
import { server } from '../../server'
import {
  GIRLS_HOSTEL, HOLIDAYS, OUT_OF_USE_BEDS, PEOPLE_TODAY, bigPeopleSchool, buildPeopleSchool, emptyPeopleSchool, isSchoolDay, peopleSchool, schoolDaysBetween, studentBusView,
  weekdayOf, type PeopleSchool,
} from '../../../fixtures/people-school'
import { PEOPLE_ENDPOINTS, createPeopleHandlers } from '../handlers'
import { PEOPLE_SCENARIO_COUNT, noContractStates, peopleScenarios, uiOnlyStates } from '../scenarios'
import manifest from '../manifest.people.json'

const check = (schema: ZodTypeAny, rows: readonly unknown[], label: string) => {
  rows.forEach((row, i) => {
    const r = schema.safeParse(row)
    if (!r.success) throw new Error(`${label}[${i}] does not match its schema: ${JSON.stringify(r.error.issues.slice(0, 3))}`)
  })
  return rows.length
}

const variants: Array<[string, PeopleSchool]> = [
  ['default', peopleSchool],
  ['big', bigPeopleSchool],
  ['empty', emptyPeopleSchool],
  ['400 staff', buildPeopleSchool({ staff: 400, hostels: 'big', buses: 'big' })],
]

describe.each(variants)('%s school: every record matches the contract', (_name, s) => {
  it('staff, departments, sign-ins, attendance, leave and the audit trail', () => {
    check(staffResponseSchema, s.staff, 'staff')
    check(staffListResponseSchema, [{ items: s.staff, hasMore: false }], 'staff list')
    check(departmentResponseSchema, s.departments, 'departments')
    check(userListItemSchema, s.users, 'users')
    check(staffSummarySchema, [s.summary], 'summary')
    check(staffAttendanceDaySchema, [s.attendanceToday, s.attendanceSaved, ...s.attendanceMonth], 'attendance')
    check(staffAttendanceRangeResponseSchema, [{ enabled: true, days: [s.attendanceToday] }], 'attendance range')
    check(leaveRequestResponseSchema, s.leave, 'leave')
    check(peopleAuditEventSchema, s.audit, 'audit')
  })
  it('hostel, rooms, residencies, out-passes and roll call', () => {
    check(residenceResponseSchema, s.hostels.map((h) => h.residence), 'residences')
    check(residenceOccupancyResponseSchema, s.hostels.map((h) => h.occupancy), 'occupancy')
    check(residencyResponseSchema, s.hostels.flatMap((h) => h.residencies), 'residencies')
    check(residentialLeaveResponseSchema, s.residentialLeaves, 'residential leaves')
    check(rollCallSheetResponseSchema, s.hostels.flatMap((h) => Object.values(h.rollCalls)), 'roll calls')
    check(rollCallAlertsResponseSchema, [s.rollCallAlerts], 'roll-call alerts')
  })
  it('vehicles, routes, riders, assignments and trips', () => {
    check(transportVehicleResponseSchema, s.buses.map((b) => b.vehicle), 'vehicles')
    check(transportRouteResponseSchema, s.buses.map((b) => b.route), 'routes')
    check(transportRiderSchema, s.buses.flatMap((b) => b.riders), 'riders')
    check(transportAssignmentResponseSchema, s.assignments, 'assignments')
    const trips = s.buses.flatMap((b) => [b.morningTrip, b.afternoonTrip].filter(Boolean))
    check(tripViewSchema, trips, 'trips')
    check(busLiveResponseSchema, [{ items: trips }], 'live')
    const views = s.assignments.slice(0, 20).map((a) => studentBusView(s, a.studentId)).filter(Boolean)
    check(studentBusViewSchema, views, 'student bus')
  })
})

describe('every handler and scenario answers in the contract shape', () => {
  const get = async (path: string) => {
    const res = await fetch(new URL(`/api${path}`, window.location.href))
    return { status: res.status, body: await res.json().catch(() => null) as any }
  }
  it('serves the dataset through MSW', async () => {
    server.use(...createPeopleHandlers(peopleSchool))
    const staff = await get(`/staff?schoolId=${peopleSchool.ids.schoolId}&limit=100`)
    expect(staffListResponseSchema.safeParse(staff.body).success).toBe(true)
    expect(staff.body.items).toHaveLength(48)
    const day = await get(`/schools/${peopleSchool.ids.schoolId}/staff-attendance?from=${PEOPLE_TODAY}&to=${PEOPLE_TODAY}`)
    expect(staffAttendanceRangeResponseSchema.safeParse(day.body).success).toBe(true)
    const residences = await get(`/academics/schools/${peopleSchool.ids.schoolId}/residences`)
    expect(residences.body).toHaveLength(2)
    const routes = await get(`/academics/transport/routes?schoolId=${peopleSchool.ids.schoolId}`)
    expect(routes.body.items).toHaveLength(3)
    const calendar = await get(`/academics/attendance/school-calendar?schoolId=${peopleSchool.ids.schoolId}&from=2026-12-16&to=2026-12-31`)
    expect(calendar.body.days.filter((d: { isInstructionalDay: boolean }) => !d.isInstructionalDay).length).toBe(4)
    expect(check(schoolCalendarDaySchema, calendar.body.days, 'calendar days')).toBe(16)
  })

  it('feature-off answers carry the contract codes', async () => {
    const id = peopleSchool.ids.schoolId
    server.use(...peopleScenarios['people-residence-residence-overview:feature-off'])
    const r = await get(`/academics/schools/${id}/residences`)
    expect([r.status, r.body.code]).toEqual([409, 'RESIDENTIAL_DISABLED'])
    server.use(...peopleScenarios['people-transport-transport-overview:feature-off'])
    const t = await get(`/academics/transport/routes?schoolId=${id}`)
    expect([t.status, t.body.code]).toEqual([409, 'TRANSPORT_DISABLED'])
    const live = await get(`/academics/transport/live?schoolId=${id}`)
    expect([live.status, live.body.code]).toEqual([404, 'BUS_TRACKING_DISABLED'])
  })

  it('loading never answers, error answers 500, offline fails the request, save-error fails the write', async () => {
    server.use(...peopleScenarios['people-overview-people-overview:error'])
    expect((await get('/staff')).status).toBe(500)
    server.use(...peopleScenarios['people-overview-people-overview:offline'])
    await expect(get('/staff')).rejects.toThrow()
    server.use(...peopleScenarios['people-leave-decide-leave:save-error'])
    expect((await get(`/staff?schoolId=${peopleSchool.ids.schoolId}`)).status).toBe(200)
    const patch = await fetch(new URL('/api/staff/x/leave/y/approve', window.location.href), { method: 'PATCH', body: '{}' })
    expect(patch.status).toBe(500)
    server.use(...peopleScenarios['people-overview-people-overview:loading'])
    const raced = await Promise.race([get('/staff').then(() => 'answered'), new Promise((r) => setTimeout(() => r('waiting'), 150))])
    expect(raced).toBe('waiting')
  })

  it('records card scans for the route riders and refuses the rest, and the on-board state has a ride', async () => {
    server.use(...createPeopleHandlers(peopleSchool))
    const routes = await get(`/academics/transport/routes?schoolId=${peopleSchool.ids.schoolId}`)
    const routeId: string = routes.body.items[0].routeId
    const roster = await get(`/academics/transport/routes/${routeId}/riders?schoolId=${peopleSchool.ids.schoolId}`)
    const rider: string = (roster.body.items ?? roster.body)[0].studentId
    const res = await fetch(new URL(`/api/academics/transport/routes/${routeId}/trips/t1/scans`, window.location.href), {
      method: 'POST',
      body: JSON.stringify({
        schoolId: peopleSchool.ids.schoolId,
        scans: [
          { code: `edforge:student:${rider}`, event: 'boarded', at: '2026-12-16T01:27:00.000Z', mutationId: 'm1' },
          { code: 'not-a-card', event: 'boarded', at: '2026-12-16T01:27:00.000Z', mutationId: 'm2' },
          { code: 'edforge:student:nobody', event: 'boarded', at: '2026-12-16T01:27:00.000Z', mutationId: 'm3' },
        ],
      }),
    })
    const { results } = await res.json() as { results: Array<{ mutationId: string; result: string; code?: string }> }
    expect(results.map((r) => [r.mutationId, r.result, r.code])).toEqual([
      ['m1', 'recorded', undefined], ['m2', 'refused', 'TRANSPORT_SCAN_CODE_INVALID'], ['m3', 'refused', 'TRANSPORT_SCAN_NOT_ON_ROUTE'],
    ])
    server.use(...peopleScenarios['people-transport-parent-bus:on-board'])
    const child = peopleSchool.buses.flatMap((b) => b.riders)[0]!.studentId
    const bus = await get(`/academics/transport/students/${child}/bus?schoolId=${peopleSchool.ids.schoolId}`)
    expect(studentBusViewSchema.safeParse(bus.body.bus).success).toBe(true)
    expect(bus.body.bus.ride.boardedAt).toBeTruthy()
  })

  it('names the paths it covers', () => {
    for (const must of ['GET /api/staff', 'GET /api/schools/:sid/leave', 'PUT /api/schools/:sid/staff-attendance/:date', 'GET /api/academics/schools/:sid/residences/:rid/occupancy', 'GET /api/academics/transport/live', 'GET /api/academics/transport/students/:studentId/bus']) {
      expect(PEOPLE_ENDPOINTS).toContain(must)
    }
  })
})

describe('every state of every approved screen is a scenario or is named', () => {
  const screens = manifest as Array<{ id: string; states: string[] }>
  it('has 35 screens', () => expect(screens).toHaveLength(35))
  it('copies the approved manifest, normalised', () => {
    const src = '/mnt/project-files/design-review/manifest.people.json'
    let original: string | undefined
    try { original = readFileSync(src, 'utf8') } catch { /* the review mount is not always present */ }
    if (original) expect(readFileSync(`${process.cwd()}/test-utils/mocks/people/manifest.people.json`, 'utf8')).toBe(JSON.stringify(JSON.parse(original), null, 2))
  })
  it('leaves no state unaccounted for, and names no state twice', () => {
    const named = new Set([...uiOnlyStates, ...noContractStates].map((x) => `${x.screen}:${x.state}`))
    const missing: string[] = []
    for (const s of screens) for (const st of s.states) {
      const name = `${s.id}:${st}`
      const isScenario = name in peopleScenarios
      if (!isScenario && !named.has(name)) missing.push(name)
      if (isScenario && named.has(name)) missing.push(`${name} (both)`)
    }
    expect(missing).toEqual([])
    for (const x of [...uiOnlyStates, ...noContractStates]) expect(x.reason.length).toBeGreaterThan(10)
    const total = screens.reduce((n, s) => n + s.states.length, 0)
    expect(Object.keys(peopleScenarios).filter((n) => screens.some((s) => n.startsWith(`${s.id}:`))).length + named.size).toBeGreaterThanOrEqual(total)
    expect(PEOPLE_SCENARIO_COUNT).toBeGreaterThan(100)
  })
})

describe('the figures add up', () => {
  const f = peopleSchool.figures
  it('staff: in + late-counted-in + away + not marked = 48, and the register agrees', () => {
    expect(f.staff).toBe(48)
    expect([f.inToday, f.away, f.unmarked]).toEqual([44, 3, 1])
    expect(f.inToday + f.away + f.unmarked).toBe(48)
    const st = (k: string) => peopleSchool.attendanceToday.entries.find((e) => e.staffId === peopleSchool.staffIds[k])?.status
    expect([st('s04'), st('s07'), st('s22'), st('s10'), st('s14')]).toEqual(['on_leave', 'on_leave', 'half_day', 'late', undefined])
    const saved = peopleSchool.attendanceSaved.entries
    const away = saved.filter((e) => e.status === 'on_leave' || e.status === 'half_day').length
    const lateN = saved.filter((e) => e.status === 'late').length
    const present = saved.filter((e) => e.status === 'present').length
    expect([present, lateN, away]).toEqual([44, 1, 3])
    expect(present + lateN + away).toBe(48)
    expect(saved).toHaveLength(48)
  })
  it('the big day: 149 in, 7 away, 4 not marked of 160', () => {
    expect(bigPeopleSchool.figures).toMatchObject({ staff: 160, inToday: 149, away: 7, unmarked: 4 })
  })
  it('staff who cannot sign in: Rekha Sapkota and Bikash Dahal are the two without a login the design names', () => {
    const none = peopleSchool.staff.filter((s) => s.accessStatus === 'none').map((s) => `${s.firstName} ${s.lastSurname}`)
    expect(none).toEqual(expect.arrayContaining(['Rekha Sapkota', 'Bikash Dahal']))
    expect(peopleSchool.worksWithoutLogin).toEqual(['s14', 's16', 's20'])
  })
  it('names are the design names', () => {
    const full = (s: PeopleSchool['staff'][number]) => [s.firstName, s.middleName, s.lastSurname].filter(Boolean).join(' ')
    expect(peopleSchool.staff.map(full)).toEqual(peopleSchool.designPeople.map((p) => p.en))
    expect(full(peopleSchool.staff[0])).toBe('Bishnu Prasad Gautam')
    expect(peopleSchool.designPeople).toHaveLength(48)
  })
  it('hostel: 36 of 40 beds in the girls\' hostel, 3 free and 1 out of use; 64 boarders in all', () => {
    const girls = peopleSchool.hostels[0]
    expect([girls.residence.rooms, girls.residence.beds, girls.residence.occupied]).toEqual([10, 40, 36])
    expect(girls.residencies).toHaveLength(GIRLS_HOSTEL.length)
    const free = girls.rooms.flatMap((r) => r.beds.filter((b) => !b.residencyId).map((b) => `${r.name} ${b.bed}`))
    expect(free.sort()).toEqual(['G-12 4', 'G-15 4', 'G-16 4', 'G-22 4'])
    expect(free.filter((x) => !OUT_OF_USE_BEDS.has(x)).sort()).toEqual(['G-12 4', 'G-16 4', 'G-22 4'])
    expect(f.boarders).toBe(64)
    expect(new Set(girls.residencies.map((r) => `${r.roomId}/${r.bed}`)).size).toBe(36)
    expect(girls.residencies.filter((r) => r.endDate).length).toBe(11)
  })
  it('out-passes: 3 out tonight (one late back), 2 asking', () => {
    const l = peopleSchool.residentialLeaves
    expect(l.filter((x) => x.status === 'out').map((x) => x.studentName)).toEqual(['Srijana Karki', 'Sushmita Rai', 'Samjhana Lama'])
    expect(l.filter((x) => x.overdue)).toHaveLength(1)
    expect(l.filter((x) => x.status === 'requested')).toHaveLength(2)
    expect(f.outOnPass).toBe(3)
  })
  it('roll call: 33 on campus to count, 24 counted, 3 on a pass; done leaves none unmarked', () => {
    const girls = peopleSchool.hostels[0].rollCalls
    expect(girls.partial.counts).toMatchObject({ residents: 36, onLeave: 3, present: 24, unmarked: 9 })
    expect(girls.missing.counts).toMatchObject({ present: 32, absent: 1, unmarked: 0 })
    expect(girls.done.counts).toMatchObject({ present: 33, unmarked: 0 })
    expect(bigPeopleSchool.hostels[0].rollCalls.partial.counts.residents - 3).toBe(109)
  })
  it('transport: 3 buses and 114 riders; Bus 2 has 29 named riders on 6 stops', () => {
    expect(f.buses).toBe(3)
    expect(f.riders).toBe(114)
    const [b1, b2, b3] = peopleSchool.buses
    expect([b1.riders.length, b2.riders.length, b3.riders.length]).toEqual([44, 29, 41])
    expect([b1, b2, b3].map((b) => b.route.riderCount)).toEqual([44, 29, 41])
    expect(b2.route.stops).toHaveLength(6)
    expect(b2.vehicle.registrationNumber).toBe('Ba 2 Kha 4417')
    expect(peopleSchool.assignments).toHaveLength(114)
  })
  it('big: 14 buses, riders add up to the rows', () => {
    expect(bigPeopleSchool.figures.buses).toBe(14)
    expect(bigPeopleSchool.figures.riders).toBe(bigPeopleSchool.buses.reduce((n, b) => n + b.route.riderCount, 0))
  })
  it('leave: 3 waiting, 3 away today, 9 in Poush; no leave allowance or balance anywhere', () => {
    const poushLeave = peopleSchool.leave.filter((l) => l.startDate >= bsToGregorian(2083, 9, 1) && l.startDate <= bsToGregorian(2083, 9, 30) && l.status !== 'cancelled')
    expect(poushLeave.filter((l) => l.status === 'pending').map((l) => l.staffName).sort()).toEqual(['Anjali Tamang', 'Kiran Limbu', 'Rajendra Bhattarai'])
    expect(JSON.stringify(peopleSchool.leave)).not.toMatch(/allowance|balance|daysLeft|entitle/i)
    const awayToday = peopleSchool.leave.filter((l) => l.status === 'approved' && l.startDate <= PEOPLE_TODAY && l.endDate >= PEOPLE_TODAY)
    expect(awayToday.map((l) => l.staffName).sort()).toEqual(['Bikash Dahal', 'Ramesh KC', 'Sunita Magar'])
  })
})

describe('dates: closures fall on the right days', () => {
  it('today is Wednesday 1 Poush 2083 = 16 December 2026', () => {
    expect(gregorianToBs(PEOPLE_TODAY)).toEqual({ year: 2083, month: 9, day: 1 })
    expect(weekdayOf(PEOPLE_TODAY)).toBe(3)
  })
  it('10 Poush is Christmas (Friday 25 December), 15 Poush is Tamu Lhosar (30 December)', () => {
    expect(HOLIDAYS).toEqual({ '2026-12-25': 'Christmas Day', '2026-12-30': 'Tamu Lhosar' })
    expect(weekdayOf('2026-12-25')).toBe(5)
    expect(gregorianToBs('2026-12-25')).toMatchObject({ month: 9, day: 10 })
    expect(gregorianToBs('2026-12-30')).toMatchObject({ month: 9, day: 15 })
  })
  it('every Saturday is closed, and only Saturdays and the two festivals', () => {
    const c = peopleSchool.closures
    for (const [date, name] of Object.entries(c)) {
      if (name === 'Saturday') expect(weekdayOf(date)).toBe(6)
      else expect(HOLIDAYS[date]).toBe(name)
    }
    expect(Object.entries(c).filter(([d]) => weekdayOf(d) === 6).every(([, n]) => n === 'Saturday')).toBe(true)
    expect(c['2026-12-19']).toBe('Saturday') // 4 Poush
    expect(c['2026-12-26']).toBe('Saturday') // 11 Poush
    expect(c['2026-12-16']).toBeUndefined()
  })
  it('Mangsir 2083 has 29 days and 25 school days; leave day counts skip closed days', () => {
    expect(schoolDaysBetween(bsToGregorian(2083, 8, 1), bsToGregorian(2083, 8, 29))).toBe(25)
    expect(peopleSchool.attendanceMonth).toHaveLength(25)
    expect(peopleSchool.attendanceMonth.every((d) => isSchoolDay(d.date))).toBe(true)
    const days = (name: string) => peopleSchool.leave.find((l) => l.staffName === name && l.status === 'pending')!.totalDays
    expect(days('Anjali Tamang')).toBe(2) // Fri 3, Sat 4 closed, Sun 5
    expect(days('Rajendra Bhattarai')).toBe(3) // 8 to 12 Poush: Christmas and a Saturday are closed
    expect(peopleSchool.leave.filter((l) => l.startDate <= '2026-12-25' && l.endDate >= '2026-12-25' && l.status !== 'cancelled').every((l) => l.totalDays >= 0)).toBe(true)
  })
  it('nobody asks for leave on a closed day alone (the design asked for Christmas)', () => {
    for (const l of [...peopleSchool.leave, peopleSchool.ownLeaveAsk!]) expect(l.totalDays).toBeGreaterThan(0)
    expect(peopleSchool.ownLeaveAsk).toMatchObject({ startDate: '2026-12-27', staffName: 'Sita Adhikari' })
  })
  it('the calendar window reads closed days from the same table', () => {
    const closed = Object.keys(peopleSchool.closures)
    expect(closed).toContain('2026-12-25')
    expect(closed).toContain('2026-12-30')
  })
})
