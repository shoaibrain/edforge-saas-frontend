/**
 * Named People scenarios: `<screen id>:<state>` -> the MSW handlers that put a
 * screen in that data state. Screen ids and states are exactly those of
 * design-review/manifest.people.json (copied beside this file).
 *
 *   server.use(...peopleScenarios['people-overview-people-overview:big'])
 *
 * Each list is complete (overrides first, then the whole dataset's handlers),
 * so `server.use` or `server.resetHandlers(...list)` both work.
 *
 * A manifest state that is not a scenario is named in one of two lists with
 * its reason, so nothing drops silently:
 *   uiOnlyStates     the difference is what the person does (a panel, a typed
 *                    search, the screen after a successful write).
 *   noContractStates the difference is data the backend has no endpoint for
 *                    at @aibrains/shared-types 0.126.0 (care, handover, boarding by anyone but the driver).
 *
 * Test code only: nothing under apps/* may import this.
 */

import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import { bsToGregorian } from '@aibrains/shared-types'
import type { StaffResponseDto, TripViewDto } from '@aibrains/shared-types'
import {
  PEOPLE_IDS, PEOPLE_TODAY, bigPeopleSchool, buildPeopleSchool, emptyPeopleSchool, nepal, peopleSchool, studentBusView, uuid,
  type PeopleBus, type PeopleHostel, type PeopleSchool,
} from '../../fixtures/people-school'
import { createPeopleHandlers } from './handlers'
import manifest from './manifest.people.json' with { type: 'json' }

const A = '/api'
const failure = (status: number, message: string, code?: string) => HttpResponse.json({ statusCode: status, message, ...(code && { code }) }, { status })
const serverError = () => failure(500, 'Internal server error')

/** Every read answers 500. */
const readsFail = (): HttpHandler[] => [http.get(`${A}/*`, serverError)]
/** Every read waits forever. */
const readsHang = (): HttpHandler[] => [http.get(`${A}/*`, async () => { await delay('infinite'); return HttpResponse.json({}) })]
/** The network is gone: every request fails the way fetch does offline. */
const offline = (): HttpHandler[] => [http.all(`${A}/*`, () => HttpResponse.error())]
/** Every write answers 500; reads still serve the data. */
const writesFail = (): HttpHandler[] => [http.post(`${A}/*`, serverError), http.put(`${A}/*`, serverError), http.patch(`${A}/*`, serverError), http.delete(`${A}/*`, serverError)]

const withData = (ds: PeopleSchool, ...over: HttpHandler[]): HttpHandler[] => [...over, ...createPeopleHandlers(ds)]
const patch = (ds: PeopleSchool, p: Partial<PeopleSchool>): PeopleSchool => ({ ...ds, ...p })

// ---- dataset variants ----
const noHostel = buildPeopleSchool({ hostels: 'none' })
const noBuses = buildPeopleSchool({ buses: 'none' })

function mapStaff(ds: PeopleSchool, key: string, f: (s: StaffResponseDto) => StaffResponseDto): PeopleSchool {
  const id = ds.staffIds[key]
  return patch(ds, { staff: ds.staff.map((s) => (s.staffId === id ? f(s) : s)) })
}
/** Sita Adhikari left on 30 Kartik 2083 (the design's "left" profile). */
const staffLeft = mapStaff(peopleSchool, 's03', (s) => ({
  ...s, employmentStatus: 'resigned', status: 'inactive', accessStatus: 'disabled', terminationDate: bsToGregorian(2083, 7, 30),
  schoolAssignments: s.schoolAssignments?.map((a) => ({ ...a, endDate: bsToGregorian(2083, 7, 30) })),
}))
const withLeave = (ds: PeopleSchool, f: (l: PeopleSchool['leave'][number]) => PeopleSchool['leave'][number] | null): PeopleSchool => patch(ds, { leave: ds.leave.flatMap((l) => { const r = f(l); return r ? [r] : [] }) })
const s05Pending = (ds: PeopleSchool) => (l: PeopleSchool['leave'][number]) => l.staffId === ds.staffIds.s05 && l.status === 'pending'
const leaveNoCover = withLeave(peopleSchool, (l) => (s05Pending(peopleSchool)(l) ? { ...l, substituteStaffId: undefined, substituteStaffName: undefined, coverageNotes: undefined } : l))
const leaveApproved = withLeave(peopleSchool, (l) => (s05Pending(peopleSchool)(l) ? { ...l, status: 'approved', approvedBy: peopleSchool.staffIds.s01, approvedByName: 'Bishnu Prasad Gautam', approvedAt: peopleSchool.now } : l))
const noLeave = patch(peopleSchool, { leave: [] })
const myLeave = patch(peopleSchool, { leave: peopleSchool.ownLeaveAsk ? [...peopleSchool.leave, peopleSchool.ownLeaveAsk] : peopleSchool.leave })
const noOwnLeave = withLeave(peopleSchool, (l) => (l.staffId === peopleSchool.staffIds.s03 ? null : l))
const savedDay = patch(peopleSchool, { attendanceToday: peopleSchool.attendanceSaved })

function mapHostel(ds: PeopleSchool, i: number, f: (h: PeopleHostel) => PeopleHostel): PeopleSchool {
  return patch(ds, { hostels: ds.hostels.map((h, k) => (k === i ? f(h) : h)) })
}
const noRooms = mapHostel(peopleSchool, 0, (h) => {
  const residence = { ...h.residence, rooms: 0, beds: 0, occupied: 0 }
  return { ...h, residence, rooms: [], residencies: [], occupancy: { residence, rooms: [] }, rollCalls: { ...h.rollCalls, partial: { ...h.rollCalls.none, residents: [] } } }
})
const rollMissing = mapHostel(peopleSchool, 0, (h) => ({ ...h, rollCalls: { ...h.rollCalls, partial: h.rollCalls.missing } }))
const rollDone = mapHostel(peopleSchool, 0, (h) => ({ ...h, rollCalls: { ...h.rollCalls, partial: h.rollCalls.done } }))
const rollNotOpen = mapHostel(peopleSchool, 0, (h) => ({ ...h, rollCalls: { ...h.rollCalls, partial: h.rollCalls.none } }))
const noPasses = patch(peopleSchool, { residentialLeaves: [] })
/** Sanju Thapa takes bed 4 in G-12 (the design's allocate-bed outcome): a new roommate for Kabita. */
const newMate = mapHostel(peopleSchool, 0, (h) => {
  const room = h.rooms.find((r) => r.name === 'G-12')!
  const studentId = uuid(8, 9001)
  const residencyId = uuid(7, 9001)
  const residency = { residencyId, schoolId: PEOPLE_IDS.schoolId, studentId, residenceId: h.residence.residenceId, roomId: room.roomId, bed: '4', startDate: peopleSchool.today, status: 'active' as const, createdAt: peopleSchool.now, updatedAt: peopleSchool.now }
  const rooms = h.rooms.map((r) => (r.roomId === room.roomId ? { ...r, beds: r.beds.map((b) => (b.bed === '4' ? { bed: '4', residencyId, studentId, studentName: 'Sanju Thapa' } : b)) } : r))
  const residence = { ...h.residence, occupied: h.residence.occupied + 1 }
  return { ...h, residence, rooms, residencies: [...h.residencies, residency], occupancy: { residence, rooms } }
})
const studentRoomBase = patch(peopleSchool, { residentialLeaves: peopleSchool.residentialLeaves.filter((l) => !(l.status === 'requested' && l.studentName === 'Kabita Magar')) })

function mapBus(ds: PeopleSchool, f: (b: PeopleBus, i: number) => PeopleBus): PeopleSchool {
  return patch(ds, { buses: ds.buses.map(f) })
}
const noTrips = mapBus(peopleSchool, (b) => ({ ...b, morningTrip: undefined, afternoonTrip: undefined }))
const standIn = mapBus(peopleSchool, (b) => (b.route.name.startsWith('Bus 2') ? { ...b, vehicle: { ...b.vehicle, driverStaffId: peopleSchool.staffIds.s20 }, route: { ...b.route, driverStaffId: peopleSchool.staffIds.s20 } } : b))
const stopped = mapBus(peopleSchool, (b) => (b.morningTrip?.position ? { ...b, morningTrip: { ...b.morningTrip, position: { ...b.morningTrip.position, speedKmh: 0 } } } : b))
const lateStart = mapBus(peopleSchool, (b) => (b.route.name.startsWith('Bus 2') && b.morningTrip ? { ...b, morningTrip: { ...b.morningTrip, startedAt: new Date(Date.parse(b.morningTrip.startedAt) + 12 * 60_000).toISOString() } } : b))
const staleSignal = mapBus(peopleSchool, (b) => (b.morningTrip?.position ? { ...b, morningTrip: { ...b.morningTrip, stale: true } } : b))
/** Bus 4 · Benighat: a route with no stops yet. */
const emptyRoute = patch(peopleSchool, {
  buses: [{ ...peopleSchool.buses[0], route: { ...peopleSchool.buses[0].route, name: 'Bus 4 · Benighat', stops: [], riderCount: 0 }, riders: [], morningTrip: undefined, afternoonTrip: undefined }],
  assignments: [],
})
/** Bus 2 on the big route: 14 stops. */
const longRoute = mapBus(bigPeopleSchool, (b) => {
  if (!b.route.name.startsWith('Bus 2')) return b
  const extra = ['Bhaise', 'Majhitar', 'Thakre', 'Sunaulo bazaar', 'Kalleri', 'Archale', 'Baireni', 'Pida']
  const hm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
  const stops = [...b.route.stops.slice(0, 2), ...extra.map((n, i) => ({ stopId: n.toLowerCase().replace(/ /g, '-'), name: n, pickupTime: hm(7 * 60 + 2 + i), dropTime: hm(16 * 60 + 20 - i) })), ...b.route.stops.slice(2)]
  return { ...b, route: { ...b.route, stops } }
})
const afternoonLive = (ds: PeopleSchool): HttpHandler => http.get(`${A}/academics/transport/live`, () => HttpResponse.json({ items: ds.buses.flatMap((b) => (b.afternoonTrip ? [b.afternoonTrip] : [])) }))

/** Aarav and Anvi, one family on two buses (the design's two-children). */
function familyBuses(ds: PeopleSchool): HttpHandler {
  return http.get(`${A}/academics/transport/students/:studentId/bus`, ({ params }) => {
    const id = String(params.studentId)
    const anvi = ds.studentIds['kid:Anvi']
    if (id === anvi) {
      const b = ds.buses[0]
      const stop = b.route.stops[1]
      return HttpResponse.json({ bus: { studentId: id, routeId: b.route.routeId, routeName: b.route.name, pickupStopId: stop.stopId, dropStopId: stop.stopId, stops: b.route.stops, trip: b.morningTrip ?? null } })
    }
    const a = ds.assignments.find((x) => x.studentId === id)
    const b = a && ds.buses.find((x) => x.route.routeId === a.routeId)
    return HttpResponse.json({ bus: a && b ? { studentId: id, routeId: b.route.routeId, routeName: b.route.name, pickupStopId: a.pickupStopId, dropStopId: a.dropStopId, stops: b.route.stops, trip: (b.morningTrip as TripViewDto | undefined) ?? null } : null })
  })
}

// ---- feature switches ----
const residentialOff = (): HttpHandler[] => ['residences*', 'residencies*', 'residential-*'].map((seg) => http.all(`${A}/academics/schools/:sid/${seg}`, () => failure(409, 'Residential life is not turned on for this school', 'RESIDENTIAL_DISABLED')))
const transportOff = (): HttpHandler[] => [
  http.all(`${A}/academics/transport/live`, () => failure(404, 'Live bus location is not turned on for this school', 'BUS_TRACKING_DISABLED')),
  http.all(`${A}/academics/transport/students/*`, () => failure(404, 'Live bus location is not turned on for this school', 'BUS_TRACKING_DISABLED')),
  http.all(`${A}/academics/transport/location-consent`, () => failure(404, 'Live bus location is not turned on for this school', 'BUS_TRACKING_DISABLED')),
  http.all(`${A}/academics/transport/*`, () => failure(409, 'Transport is not turned on for this school', 'TRANSPORT_DISABLED')),
]
const attendanceOff = (): HttpHandler[] => [http.get(`${A}/schools/:sid/staff-attendance`, () => HttpResponse.json({ enabled: false, days: [] }))]

// ---------------------------------------------------------------------------
// the table
// ---------------------------------------------------------------------------

type Maker = () => HttpHandler[]
interface ScreenPlan {
  /** Data states beyond the generic ones; the rest of the manifest's states must be listed in `ui` or `gap`. */
  data: Record<string, Maker>
  ui?: Record<string, string>
  gap?: Record<string, string>
  /** Which flag the screen sits behind. */
  flag?: 'residential' | 'transport' | 'attendance'
  /** The write that fails in `save-error`/`error` for forms (default: every write). */
  writeError?: HttpHandler[]
  /** Screens whose `error` state is a failed write, not a failed read. */
  errorIsWrite?: boolean
  /** No endpoint at all: every state is a gap. */
  noEndpoint?: string
}

const base = (ds: PeopleSchool = peopleSchool): Maker => () => withData(ds)
const plan = (screen: Omit<ScreenPlan, 'data'> & { data?: Record<string, Maker> }): ScreenPlan => ({ data: {}, ...screen })

const WRITE_ONLY_UI = 'the screen after a successful write; default write handlers already answer 2xx and the screen shows its own confirmation'

const NO_CARE = 'care enrollment, handover, collectors and incidents have no endpoint in the contract (@aibrains/shared-types 0.126.0, tenant-api-prod.json c252b5b3)'

const PLANS: Record<string, ScreenPlan> = {
  'overview__people-overview': plan({ data: { empty: () => withData(emptyPeopleSchool), big: base(bigPeopleSchool) } }),
  'staff__staff-directory': plan({ data: { empty: () => withData(emptyPeopleSchool), big: base(bigPeopleSchool) }, ui: { filtered: 'typing "Hostel" in the search box; the filter is client-side over the roster (and the design shows no match although two wardens have "hostel" in their job)' } }),
  'staff__staff-profile': plan({ data: { left: base(staffLeft) } }),
  'staff__add-staff': plan({
    data: { error: () => withData(peopleSchool, http.post(`${A}/staff`, () => failure(409, 'A user with this email already exists')), http.post(`${A}/staff/with-user`, () => failure(409, 'A user with this email already exists'))) },
    ui: { empty: 'the blank form; nothing is fetched until a field is typed', done: WRITE_ONLY_UI },
    errorIsWrite: true,
  }),
  'staff__give-login': plan({
    data: { error: () => withData(peopleSchool, http.post(`${A}/staff/:id/account`, serverError)) },
    ui: { sent: WRITE_ONLY_UI },
    errorIsWrite: true,
  }),
  'leave__leave-board': plan({ data: { empty: base(noLeave), big: base(bigPeopleSchool) } }),
  'leave__decide-leave': plan({
    data: { 'no-cover': base(leaveNoCover), approved: base(leaveApproved) },
    ui: { readonly: 'the vice principal opens the same request read-only: a persona (permission) difference, same data' },
  }),
  'leave__record-leave': plan({
    ui: { empty: 'nobody chosen yet: the form before a person is picked', 'half-day': 'the "Afternoon" chip chosen in the form', 'several-days': 'the "This week" chip chosen in the form', saved: WRITE_ONLY_UI },
  }),
  'leave__my-leave': plan({ data: { default: base(myLeave), empty: base(noOwnLeave) } }),
  'leave__ask-for-leave': plan({ ui: { empty: 'no day chosen yet in the form', sent: WRITE_ONLY_UI } }),
  'attendance__staff-attendance-day': plan({
    flag: 'attendance',
    data: {
      empty: () => withData(patch(peopleSchool, { closures: { ...peopleSchool.closures, [peopleSchool.today]: 'Closed' } }), http.get(`${A}/schools/:sid/staff-attendance`, () => HttpResponse.json({ enabled: true, days: [] }))),
      saved: base(savedDay),
      big: base(bigPeopleSchool),
    },
  }),
  'attendance__attendance-month': plan({
    flag: 'attendance',
    data: { empty: () => withData(peopleSchool, http.get(`${A}/schools/:sid/staff-attendance`, () => HttpResponse.json({ enabled: true, days: [] }))), big: base(bigPeopleSchool) },
  }),
  'residence__residence-overview': plan({ flag: 'residential', data: { empty: base(noHostel), big: base(bigPeopleSchool) } }),
  'residence__rooms-and-beds': plan({
    flag: 'residential',
    data: { empty: base(noRooms), big: base(bigPeopleSchool) },
    ui: { session: 'the Tonight / From 1 Baisakh switch: a client-side projection from the class-10 residencies\' endDate (1 Baisakh 2084), which the default data already carries', selected: 'a free bed tapped, opening Give a bed' },
  }),
  'residence__allocate-bed': plan({
    flag: 'residential',
    data: { error: () => withData(peopleSchool, http.post(`${A}/academics/schools/:sid/residencies`, () => failure(409, 'That bed was given a moment ago'))) },
    ui: { empty: 'the first step before a student is typed (the list of boarders without a bed is not an endpoint)', done: WRITE_ONLY_UI },
    errorIsWrite: true,
  }),
  'residence__warden-roll-call': plan({
    flag: 'residential',
    data: { missing: base(rollMissing), done: base(rollDone), empty: base(rollNotOpen), big: base(bigPeopleSchool) },
  }),
  'residence__out-passes': plan({ flag: 'residential', data: { empty: base(noPasses) }, ui: { deciding: 'a request opened in the decision panel' } }),
  'residence__student-room': plan({
    flag: 'residential',
    data: { default: base(studentRoomBase), 'new-mate': base(newMate), asked: base(peopleSchool), empty: () => withData(studentRoomBase, http.get(`${A}/academics/schools/:sid/residencies`, () => HttpResponse.json([]))) },
    gap: { 'sick-bay': NO_CARE + ' (sick-bay stays)' },
  }),
  'residence__parent-care': plan({ noEndpoint: NO_CARE }),
  'residence__caretaker-pickup': plan({ noEndpoint: NO_CARE }),
  'residence__care-week': plan({ noEndpoint: NO_CARE + ' (daycare rooms, ratios, waiting list)' }),
  'residence__sick-bay': plan({ noEndpoint: NO_CARE + ' (sick-bay stays, medicine orders, doses)' }),
  'residence__incidents': plan({ noEndpoint: NO_CARE + ' (incidents and parent acknowledgement)' }),
  'residence__visitors': plan({ noEndpoint: NO_CARE + ' (visits)' }),
  'transport__transport-overview': plan({
    flag: 'transport',
    data: { empty: base(noBuses), big: base(bigPeopleSchool), afternoon: () => withData(peopleSchool, afternoonLive(peopleSchool)) },
    gap: { missing: 'a child who got off but is not in class needs handover events and class attendance; neither is in the transport contract' },
  }),
  'transport__route-detail': plan({
    flag: 'transport',
    data: { empty: base(emptyRoute), big: base(longRoute) },
    ui: { afternoon: 'the Morning / Afternoon switch: one route carries pickupTime and dropTime per stop, so it is a client-side view of the same data' },
  }),
  'transport__add-route': plan({
    flag: 'transport',
    data: { error: () => withData(peopleSchool, http.post(`${A}/academics/transport/routes`, () => failure(409, 'The chosen driver already drives Bus 2 at that time'))) },
    ui: { empty: 'the blank first step', done: WRITE_ONLY_UI },
    errorIsWrite: true,
  }),
  'transport__helper-trip': plan({
    flag: 'transport',
    data: { before: base(noTrips) },
    gap: {
      drop: 'who collected a child at the stop has no endpoint, and the helper cannot record boarding: Card scans exist since 0.126.0 (POST .../trips/{tripId}/scans), but only the driver who started the trip may send them (403 TRANSPORT_NOT_TRIP_DRIVER)',
      'no-one': 'the "No one on board" check and "Stays on the bus" have no endpoint in the contract',
      end: 'ending a trip after the back-of-bus check: only DELETE trip exists, with no check result',
      wrong: '"Something\'s wrong" alerts have no endpoint in the contract',
    },
  }),
  'transport__driver-trip': plan({
    flag: 'transport',
    data: { before: base(noTrips), 'stand-in': base(standIn), stopped: base(stopped) },
    gap: { delay: 'delay reasons have no endpoint in the contract' },
    ui: { done: 'the screen after the driver ends the trip (DELETE trip answers 204)' },
  }),
  'transport__parent-bus': plan({
    flag: 'transport',
    data: {
      late: base(lateStart),
      // The design's receipt: dropped at Thopal at 4:22 PM.
      afternoon: () => withData(peopleSchool, http.get(`${A}/academics/transport/students/:studentId/bus`, ({ params }) =>
        HttpResponse.json({ bus: studentBusView(peopleSchool, String(params.studentId), 'from_school', { droppedAt: nepal(PEOPLE_TODAY, '16:22') }) }))),
      // The design: got on at Gajuri bazaar at 7:12 AM.
      'on-board': () => withData(peopleSchool, http.get(`${A}/academics/transport/students/:studentId/bus`, ({ params }) =>
        HttpResponse.json({ bus: studentBusView(peopleSchool, String(params.studentId), 'to_school', { boardedAt: nepal(PEOPLE_TODAY, '07:12') }) }))),
      'no-bus': () => withData(peopleSchool, http.get(`${A}/academics/transport/students/:studentId/bus`, () => HttpResponse.json({ bus: null }))),
      'two-children': () => withData(peopleSchool, familyBuses(peopleSchool)),
      stale: base(staleSignal),
    },
    ui: { 'not-riding': 'the Not riding panel opened' },
  }),
  'transport__someone-else': plan({ noEndpoint: 'collectors ("someone else collects") have no endpoint in the contract' }),
  'transport__gate-boarding': plan({
    flag: 'transport',
    data: { empty: base(emptyRoute) },
    gap: {
      'wrong-bus': 'a gate iPad cannot scan riders on: Card scans exist since 0.126.0 (POST .../trips/{tripId}/scans), but only the driver who started the trip may send them (403 TRANSPORT_NOT_TRIP_DRIVER). The wrong-route refusal itself exists: TRANSPORT_SCAN_NOT_ON_ROUTE',
      'all-on': 'a gate iPad cannot scan riders on: Card scans exist since 0.126.0 (POST .../trips/{tripId}/scans), but only the driver who started the trip may send them (403 TRANSPORT_NOT_TRIP_DRIVER)',
    },
  }),
  'transport__vehicles': plan({
    flag: 'transport',
    data: { empty: () => withData(patch(peopleSchool, { buses: [] })), big: base(bigPeopleSchool) },
    ui: { upload: 'the paper upload panel opened (vehicle papers have no endpoint; see the report)' },
  }),
  'transport__go-home': plan({ noEndpoint: 'releasing a class to the buses ("go home") has no endpoint in the contract' }),
  'transport__transport-rules': plan({ noEndpoint: 'transport rules (which papers a bus needs, times) have no endpoint in the contract' }),
}

// ---------------------------------------------------------------------------
// build the map
// ---------------------------------------------------------------------------

export const peopleScenarios: Record<string, HttpHandler[]> = {}
export const uiOnlyStates: Array<{ screen: string; state: string; reason: string }> = []
export const noContractStates: Array<{ screen: string; state: string; reason: string }> = []

interface ManifestScreen { id: string; flow: string; states: string[] }

for (const m of manifest as ManifestScreen[]) {
  const key = `${m.flow}__${m.id.slice(`people-${m.flow}-`.length)}`
  const p = PLANS[key]
  if (!p) throw new Error(`No scenario plan for ${key}`)
  for (const state of m.states) {
    const name = `${m.id}:${state}`
    if (p.noEndpoint) { noContractStates.push({ screen: m.id, state, reason: p.noEndpoint }); continue }
    if (p.ui?.[state]) { uiOnlyStates.push({ screen: m.id, state, reason: p.ui[state] }); continue }
    if (p.gap?.[state]) { noContractStates.push({ screen: m.id, state, reason: p.gap[state] }); continue }
    let list: HttpHandler[] | undefined
    if (p.data[state]) list = p.data[state]()
    else if (state === 'default') list = withData(peopleSchool)
    else if (state === 'loading') list = withData(peopleSchool, ...readsHang())
    else if (state === 'offline') list = withData(peopleSchool, ...offline())
    else if (state === 'save-error') list = withData(peopleSchool, ...writesFail())
    else if (state === 'error') list = p.errorIsWrite ? withData(peopleSchool, ...writesFail()) : withData(peopleSchool, ...readsFail())
    if (!list) throw new Error(`State ${name} is neither a scenario, a UI-only state nor a gap`)
    peopleScenarios[name] = list
    if (state === 'default' && p.flag) {
      peopleScenarios[`${m.id}:feature-off`] = withData(peopleSchool, ...(p.flag === 'residential' ? residentialOff() : p.flag === 'transport' ? transportOff() : attendanceOff()))
    }
  }
}

// Scenarios beyond the manifest's states (a plan's own extra data states).
for (const m of manifest as ManifestScreen[]) {
  const p = PLANS[`${m.flow}__${m.id.slice(`people-${m.flow}-`.length)}`]
  for (const [state, make] of Object.entries(p.data)) {
    if (!m.states.includes(state)) peopleScenarios[`${m.id}:${state}`] = make()
  }
}

export const PEOPLE_SCENARIO_COUNT = Object.keys(peopleScenarios).length
