/**
 * MSW handlers for every People endpoint: the ones the People app calls today
 * (staff, leave, staff attendance, school calendar, departments, accounts) and
 * the batch-3 reads (residences, rooms and beds, residencies, out-passes, roll
 * call, transport vehicles, routes, riders, live bus).
 *
 * Paths are the API Gateway paths (server/lib/tenant-api-prod.json at
 * a1474ca, plus the boarding scans added at c252b5b3) under the client's `/api` base. Bodies are the bare responses the
 * services send (the client unwraps `{ data }` when there is one).
 * Feature-off answers: residential 409 RESIDENTIAL_DISABLED, transport 409
 * TRANSPORT_DISABLED, live bus 404 BUS_TRACKING_DISABLED.
 *
 * Test code only: nothing under apps/* may import this.
 */

import { http, HttpResponse, type HttpHandler } from 'msw'
import { PEOPLE_IDS, peopleSchool, studentBusView, addDays, type PeopleSchool } from '../../fixtures/people-school'

const API = '/api'
const json = (body: unknown, status = 200) => HttpResponse.json(body as never, { status })
const notFound = (what: string) => json({ statusCode: 404, message: `${what} not found` }, 404)
const q = (request: Request, key: string) => new URL(request.url).searchParams.get(key)

/** A cursor page of `items`: the cursor is the offset of the next page. */
function page<T>(items: T[], request: Request, def = 100) {
  const limit = Number(q(request, 'limit')) || def
  const start = Number(q(request, 'cursor')) || 0
  const slice = items.slice(start, start + limit)
  const more = start + limit < items.length
  return { items: slice, hasMore: more, ...(more && { lastEvaluatedKey: String(start + limit) }), total: items.length }
}

export function createPeopleHandlers(s: PeopleSchool = peopleSchool): HttpHandler[] {
  const staffById = (id: string) => s.staff.find((x) => x.staffId === id)
  const userById = (id: string) => s.users.find((x) => x.userId === id)
  const hostelOf = (residenceId: string) => s.hostels.find((h) => h.residence.residenceId === residenceId)
  const busOfRoute = (routeId: string) => s.buses.find((b) => b.route.routeId === routeId)
  const created = (body: unknown, extra: Record<string, unknown> = {}) => json({ ...(body as object), ...extra }, 201)
  const stamp = { createdAt: s.now, updatedAt: s.now }

  const identity: HttpHandler[] = [
    // ---- sign-ins ----
    http.get(`${API}/users/summary`, () => json({ items: s.users.filter((u) => u.lastLoginAt).map((u) => ({ userId: u.userId, lastSeenAt: u.lastLoginAt })) })),
    http.get(`${API}/users`, ({ request }) => {
      const term = q(request, 'search')?.toLowerCase()
      const items = s.users.filter((u) => !term || u.email.toLowerCase() === term || `${u.firstName} ${u.lastName}`.toLowerCase().includes(term))
      return json(page(items, request))
    }),
    http.post(`${API}/users`, async ({ request }) => created(await request.json(), { userId: PEOPLE_IDS.tenantId, status: 'pending', accountStatus: 'invited', globalRole: 'TenantUser', ...stamp })),
    http.get(`${API}/users/:id/assignments`, ({ params }) => json({ userId: params.id, assignments: [{ schoolId: PEOPLE_IDS.schoolId, schoolName: s.schoolName, role: 'Staff' }] })),
    http.get(`${API}/users/:id/roles`, ({ params }) => {
      const u = userById(String(params.id))
      if (!u) return notFound('User')
      return json({ userId: u.userId, globalRole: u.globalRole, schoolRoles: u.schoolRoles.flatMap((r) => r.roles.map((role) => ({ userId: u.userId, schoolId: r.schoolId, schoolName: s.schoolName, role, roles: [role], isActive: true, assignedAt: s.now, assignedBy: u.userId }))) })
    }),
    http.post(`${API}/users/:id/roles`, () => json({}, 201)),
    http.post(`${API}/users/:id/invitations`, () => json({ sentAt: s.now }, 201)),
    http.get(`${API}/users/:id/security/sessions`, ({ params }) => json({ sessions: [], total: 0, currentSessionId: String(params.id) })),
    http.get(`${API}/users/:id/security`, ({ params }) => {
      const u = userById(String(params.id))
      if (!u) return notFound('User')
      return json({ userId: u.userId, email: u.email, mfaEnabled: u.mfaEnabled ?? null, mfaMethod: null, lastLoginAt: u.lastLoginAt ?? null, lastLoginIp: null, lastLoginDevice: null, passwordLastChangedAt: null, accountLocked: false, failedLoginAttempts: 0, activeSessions: 0, recommendations: [] })
    }),
    http.get(`${API}/users/:id`, ({ params }) => { const u = userById(String(params.id)); return u ? json(u) : notFound('User') }),
    http.patch(`${API}/users/:id`, async ({ params, request }) => json({ ...(userById(String(params.id)) ?? {}), ...(await request.json() as object) })),
    http.delete(`${API}/users/:id`, () => new HttpResponse(null, { status: 204 })),
    http.post(`${API}/sessions/user/:id/revoke-all`, () => json({ revokedCount: 0 })),

    // ---- staff ----
    http.get(`${API}/staff/summary`, () => json(s.summary)),
    http.get(`${API}/staff/by-email`, ({ request }) => {
      const found = s.staff.find((x) => x.email === q(request, 'email'))
      return found ? json(found) : notFound('Staff')
    }),
    http.get(`${API}/staff/search/:term`, ({ params, request }) => {
      const t = decodeURIComponent(String(params.term)).toLowerCase()
      return json(page(s.staff.filter((x) => `${x.firstName} ${x.middleName ?? ''} ${x.lastSurname} ${x.title ?? ''}`.toLowerCase().includes(t)), request))
    }),
    http.get(`${API}/staff`, ({ request }) => json(page(s.staff.filter((x) => !q(request, 'schoolId') || x.primarySchoolId === q(request, 'schoolId')), request))),
    http.post(`${API}/staff/with-user`, async ({ request }) => created(await request.json(), { staffId: PEOPLE_IDS.schoolId, tenantId: PEOPLE_IDS.tenantId, ...stamp })),
    http.post(`${API}/staff`, async ({ request }) => created(await request.json(), { staffId: PEOPLE_IDS.schoolId, tenantId: PEOPLE_IDS.tenantId, employmentStatus: 'active', status: 'active', ...stamp })),
    http.post(`${API}/staff/:id/account`, ({ params }) => json({ staffId: params.id, userId: PEOPLE_IDS.tenantId, outcome: 'created', accessStatus: 'invited' }, 201)),
    http.patch(`${API}/staff/:id/account`, ({ params }) => json({ staffId: params.id, userId: PEOPLE_IDS.tenantId, outcome: 'linked', accessStatus: 'invited' })),
    http.get(`${API}/staff/:id/assignments`, ({ params }) => {
      const st = staffById(String(params.id))
      return json({ items: (st?.schoolAssignments ?? []).map((a, i) => ({ assignmentId: PEOPLE_IDS.academicYearId.replace(/\d$/, String(i)), ...a, staffId: st!.staffId, isPrimary: !!a.isPrimary, assignmentStatus: 'active', staffName: `${st!.firstName} ${st!.lastSurname}`, ...stamp })) })
    }),
    http.post(`${API}/staff/:id/assignments`, async ({ request }) => created(await request.json(), stamp)),
    http.patch(`${API}/staff/:id/assignments/:aid`, async ({ request }) => json(await request.json())),
    http.delete(`${API}/staff/:id/assignments/:aid`, () => new HttpResponse(null, { status: 204 })),
    http.get(`${API}/staff/:id/employment-status`, () => json({ item: null })),
    http.patch(`${API}/staff/:id/employment-status`, async ({ request }) => json(await request.json())),
    http.delete(`${API}/staff/:id/employment-status`, () => new HttpResponse(null, { status: 204 })),
    http.get(`${API}/staff/:id/employment-history`, () => json({ items: [] })),
    http.get(`${API}/staff/:id/credentials`, () => json({ items: [] })),
    http.post(`${API}/staff/:id/credentials`, async ({ request }) => created(await request.json(), stamp)),
    http.patch(`${API}/staff/:id/credentials/:cid`, async ({ request }) => json(await request.json())),
    http.delete(`${API}/staff/:id/credentials/:cid`, () => new HttpResponse(null, { status: 204 })),
    http.get(`${API}/staff/:id/trainings`, () => json({ items: [] })),
    http.post(`${API}/staff/:id/trainings`, async ({ request }) => created(await request.json(), stamp)),
    http.patch(`${API}/staff/:id/trainings/:tid`, async ({ request }) => json(await request.json())),
    http.delete(`${API}/staff/:id/trainings/:tid`, () => new HttpResponse(null, { status: 204 })),
    http.get(`${API}/staff/:id/leave`, ({ params }) => json({ items: s.leave.filter((l) => l.staffId === params.id) })),
    http.post(`${API}/staff/:id/leave`, async ({ params, request }) => {
      const st = staffById(String(params.id))
      const body = (await request.json()) as Record<string, unknown>
      return created(body, { leaveId: PEOPLE_IDS.academicYearId, staffId: params.id, staffName: st ? `${st.firstName} ${st.lastSurname}` : '', tenantId: PEOPLE_IDS.tenantId, schoolId: PEOPLE_IDS.schoolId, status: 'pending', totalDays: 1, ...stamp })
    }),
    ...(['approve', 'reject', 'cancel'] as const).map((verb) =>
      http.patch(`${API}/staff/:id/leave/:lid/${verb}`, ({ params }) => {
        const l = s.leave.find((x) => x.leaveId === params.lid)
        return l ? json({ ...l, status: verb === 'approve' ? 'approved' : verb === 'reject' ? 'rejected' : 'cancelled' }) : notFound('Leave')
      })),
    http.get(`${API}/staff/:id/leave/:lid`, ({ params }) => { const l = s.leave.find((x) => x.leaveId === params.lid); return l ? json(l) : notFound('Leave') }),
    http.get(`${API}/staff/:id`, ({ params }) => { const st = staffById(String(params.id)); return st ? json(st) : notFound('Staff') }),
    http.patch(`${API}/staff/:id`, async ({ params, request }) => json({ ...(staffById(String(params.id)) ?? {}), ...(await request.json() as object) })),
    http.delete(`${API}/staff/:id`, () => new HttpResponse(null, { status: 204 })),

    // ---- the school ----
    http.get(`${API}/schools/:sid/departments`, () => json({ items: s.departments })),
    http.get(`${API}/schools/:sid/academic-years/current`, () => json(s.academicYear)),
    http.get(`${API}/schools/:sid/class-periods`, () => json({ items: [] })),
    http.get(`${API}/schools/:sid/configuration`, () => json({ schoolId: PEOPLE_IDS.schoolId, schoolDays: [0, 1, 2, 3, 4, 5], features: { staffAttendance: true } })),
    http.get(`${API}/schools`, () => json({ items: [{ schoolId: PEOPLE_IDS.schoolId, name: s.schoolName, schoolCode: 'JSS' }] })),
    http.get(`${API}/schools/:sid/calendar-dates`, ({ request }) => {
      const from = q(request, 'startDate') ?? s.windowFrom
      const to = q(request, 'endDate') ?? from
      const items = []
      for (let d = from; d <= to && items.length < 400; d = addDays(d, 1)) {
        const name = s.closures[d]
        const closed = name !== undefined
        const dow = new Date(`${d}T00:00:00Z`).getUTCDay()
        items.push({
          calendarDateId: `${PEOPLE_IDS.schoolId}:${d}`, schoolId: PEOPLE_IDS.schoolId, academicYearId: PEOPLE_IDS.academicYearId, tenantId: PEOPLE_IDS.tenantId, date: d,
          calendarEvents: closed && name !== 'Saturday' ? [{ eventType: 'holiday', description: name, isAllDay: true }] : [],
          isInstructionalDay: !closed, isHoliday: closed && name !== 'Saturday', isWeekend: name === 'Saturday',
          dayOfWeek: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][dow], ...stamp,
        })
      }
      return json({ items, hasMore: false })
    }),
    http.get(`${API}/academics/attendance/school-calendar`, ({ request }) => {
      const from = q(request, 'from') ?? s.today
      const to = q(request, 'to') ?? from
      const days = []
      for (let d = from; d <= to && days.length < 400; d = addDays(d, 1)) {
        const name = s.closures[d]
        const weekend = name === 'Saturday'
        days.push({ date: d, weekday: new Date(`${d}T00:00:00Z`).getUTCDay(), calendarDate: d, isInstructionalDay: name === undefined, ...(name && { reason: weekend ? 'weekend' : 'holiday', name: weekend ? undefined : name }), source: weekend ? 'week' : 'calendar' })
      }
      return json({ days })
    }),
    http.get(`${API}/academics/sections`, ({ request }) => {
      const teacher = q(request, 'teacherId')
      return json({ items: s.sections.filter((x) => !teacher || x.primaryTeacherId === teacher), hasMore: false })
    }),

    // ---- leave ----
    http.get(`${API}/schools/:sid/leave`, ({ request }) => {
      const from = q(request, 'from') ?? s.windowFrom
      const to = q(request, 'to') ?? s.windowTo
      const status = q(request, 'status')
      let items = s.leave.filter((l) => l.startDate <= to && l.endDate >= from && (!status || l.status === status))
      if (q(request, 'view') === 'counts') {
        const days = new Map<string, number>()
        for (const l of items.filter((x) => x.status === 'approved')) for (let d = l.startDate < from ? from : l.startDate; d <= l.endDate && d <= to; d = addDays(d, 1)) days.set(d, (days.get(d) ?? 0) + 1)
        return json({ items: [...days].map(([date, count]) => ({ date, count })), truncated: false })
      }
      if (q(request, 'involving') === 'me') items = items.slice(0, 0)
      return json({ items, truncated: false })
    }),

    // ---- staff attendance ----
    http.get(`${API}/schools/:sid/staff-attendance`, ({ request }) => {
      const from = q(request, 'from') ?? s.today
      const to = q(request, 'to') ?? from
      const days = [...s.attendanceMonth, s.attendanceToday].filter((d) => d.date >= from && d.date <= to)
      return json({ enabled: true, days })
    }),
    http.put(`${API}/schools/:sid/staff-attendance/:date`, async ({ params, request }) => {
      const body = (await request.json()) as { entries: unknown[]; expectedVersion?: number }
      return json({ schoolId: PEOPLE_IDS.schoolId, date: params.date, entries: body.entries, markedBy: s.users[0]?.userId ?? PEOPLE_IDS.tenantId, markedAt: s.now, version: (body.expectedVersion ?? 0) + 1 })
    }),
    http.get(`${API}/audit/people`, () => json({ items: s.audit, hasMore: false })),
  ]

  const residential = (): HttpHandler[] => {
    const base = `${API}/academics/schools/:sid`
    return [
      http.get(`${base}/residences`, () => json(s.hostels.map((h) => h.residence))),
      http.post(`${base}/residences`, async ({ request }) => created(await request.json(), { residenceId: PEOPLE_IDS.academicYearId, schoolId: PEOPLE_IDS.schoolId, isActive: true, rooms: 0, beds: 0, occupied: 0, ...stamp })),
      http.patch(`${base}/residences/:rid`, async ({ params, request }) => json({ ...(hostelOf(String(params.rid))?.residence ?? {}), ...(await request.json() as object) })),
      http.put(`${base}/residences/:rid/rooms/:roomId`, async ({ params, request }) => json({ roomId: params.roomId, residenceId: params.rid, status: 'available', ...(await request.json() as object) })),
      http.get(`${base}/residences/:rid/occupancy`, ({ params }) => { const h = hostelOf(String(params.rid)); return h ? json(h.occupancy) : notFound('Residence') }),
      http.get(`${base}/residences/:rid/roll-calls/:date/:session`, ({ params }) => {
        const h = hostelOf(String(params.rid))
        if (!h) return notFound('Residence')
        const sheet = params.date === s.today && params.session === 'evening' ? h.rollCalls.partial : { ...h.rollCalls.none, date: String(params.date), session: String(params.session) as 'evening' }
        return json(sheet)
      }),
      http.put(`${base}/residences/:rid/roll-calls/:date/:session`, ({ params }) => { const h = hostelOf(String(params.rid)); return h ? json(h.rollCalls.done) : notFound('Residence') }),
      http.get(`${base}/residential-roll-call-alerts`, () => json(s.rollCallAlerts)),
      http.get(`${base}/residencies`, ({ request }) => {
        const status = q(request, 'status') ?? 'active'
        const rid = q(request, 'residenceId')
        const sid = q(request, 'studentId')
        return json(s.hostels.flatMap((h) => h.residencies).filter((r) => (status === 'all' || r.status === status) && (!rid || r.residenceId === rid) && (!sid || r.studentId === sid)))
      }),
      http.post(`${base}/residencies`, async ({ request }) => created(await request.json(), { residencyId: PEOPLE_IDS.academicYearId, schoolId: PEOPLE_IDS.schoolId, status: 'active', ...stamp })),
      http.post(`${base}/residencies/:id/move`, async ({ request }) => created(await request.json(), { residencyId: PEOPLE_IDS.academicYearId, schoolId: PEOPLE_IDS.schoolId, status: 'active', ...stamp })),
      http.post(`${base}/residencies/:id/end`, ({ params }) => json({ ...s.hostels.flatMap((h) => h.residencies).find((r) => r.residencyId === params.id), status: 'ended' })),
      http.post(`${base}/residencies/:id/fee-sync`, () => json({})),
      http.get(`${base}/residential-leaves`, ({ request }) => {
        const status = q(request, 'status') ?? 'open'
        const open = ['requested', 'approved', 'out']
        return json(s.residentialLeaves.filter((l) => (status === 'all' ? true : status === 'open' ? open.includes(l.status) : l.status === status) && (q(request, 'overdue') !== 'true' || l.overdue) && (!q(request, 'studentId') || l.studentId === q(request, 'studentId'))))
      }),
      http.post(`${base}/residential-leaves`, async ({ request }) => created(await request.json(), { leaveId: PEOPLE_IDS.academicYearId, schoolId: PEOPLE_IDS.schoolId, status: 'requested', overdue: false, ...stamp })),
      ...(['decide', 'out', 'return', 'cancel'] as const).map((verb) =>
        http.post(`${base}/residential-leaves/:lid/${verb}`, ({ params }) => {
          const l = s.residentialLeaves.find((x) => x.leaveId === params.lid)
          return l ? json({ ...l, status: verb === 'decide' ? 'approved' : verb === 'out' ? 'out' : verb === 'return' ? 'returned' : 'cancelled' }) : notFound('Leave')
        })),
    ]
  }

  const transport = (): HttpHandler[] => {
    const t = `${API}/academics/transport`
    return [
      http.get(`${t}/vehicles`, () => json({ items: s.buses.map((b) => b.vehicle) })),
      http.post(`${t}/vehicles`, async ({ request }) => created(await request.json(), { vehicleId: PEOPLE_IDS.academicYearId, schoolId: PEOPLE_IDS.schoolId, isActive: true, version: 1, ...stamp })),
      http.patch(`${t}/vehicles/:vid`, async ({ params, request }) => json({ ...(s.buses.find((b) => b.vehicle.vehicleId === params.vid)?.vehicle ?? {}), ...(await request.json() as object) })),
      http.get(`${t}/routes`, () => json({ items: s.buses.map((b) => b.route) })),
      http.post(`${t}/routes`, async ({ request }) => created(await request.json(), { routeId: PEOPLE_IDS.academicYearId, schoolId: PEOPLE_IDS.schoolId, isActive: true, riderCount: 0, version: 1, ...stamp })),
      http.get(`${t}/routes/:rid/riders`, ({ params }) => { const b = busOfRoute(String(params.rid)); return b ? json({ route: b.route, items: b.riders }) : notFound('Route') }),
      http.get(`${t}/routes/:rid`, ({ params }) => { const b = busOfRoute(String(params.rid)); return b ? json(b.route) : notFound('Route') }),
      http.patch(`${t}/routes/:rid`, async ({ params, request }) => json({ ...(busOfRoute(String(params.rid))?.route ?? {}), ...(await request.json() as object) })),
      http.get(`${t}/assignments/:studentId`, ({ params }) => json({ assignment: s.assignments.find((a) => a.studentId === params.studentId) ?? null })),
      http.put(`${t}/assignments/:studentId`, async ({ params, request }) => json({ studentId: params.studentId, ...(await request.json() as object) })),
      http.delete(`${t}/assignments/:studentId`, () => new HttpResponse(null, { status: 204 })),
      http.get(`${t}/location-consent`, () => json({ consentVersion: 'bus-location-v1', consent: null })),
      http.put(`${t}/location-consent`, () => json({ consentVersion: 'bus-location-v1', consent: { schoolId: PEOPLE_IDS.schoolId, staffId: s.staff[0]?.staffId ?? PEOPLE_IDS.tenantId, consentVersion: 'bus-location-v1', status: 'granted', grantedAt: s.now, updatedAt: s.now } })),
      http.delete(`${t}/location-consent`, () => new HttpResponse(null, { status: 204 })),
      http.post(`${t}/routes/:rid/trips`, ({ params }) => { const b = busOfRoute(String(params.rid)); return b?.morningTrip ? json(b.morningTrip, 201) : notFound('Route') }),
      http.post(`${t}/routes/:rid/trips/:tid/locations`, () => json({ kept: true })),
      // Card scans by the trip's driver: a rider of the route is recorded, anyone else is refused.
      http.post(`${t}/routes/:rid/trips/:tid/scans`, async ({ params, request }) => {
        const b = busOfRoute(String(params.rid))
        if (!b) return notFound('Route')
        const body = (await request.json()) as { scans: Array<{ code: string; mutationId: string }> }
        const riders = new Set(b.riders.map((r) => r.studentId))
        return json({
          results: body.scans.map((scan) => {
            const studentId = scan.code.startsWith('edforge:student:') ? scan.code.slice('edforge:student:'.length) : undefined
            if (!studentId) return { mutationId: scan.mutationId, result: 'refused', code: 'TRANSPORT_SCAN_CODE_INVALID' }
            if (!riders.has(studentId)) return { mutationId: scan.mutationId, studentId, result: 'refused', code: 'TRANSPORT_SCAN_NOT_ON_ROUTE' }
            return { mutationId: scan.mutationId, studentId, result: 'recorded' }
          }),
        })
      }),
      http.delete(`${t}/routes/:rid/trips/:tid`, () => new HttpResponse(null, { status: 204 })),
      http.get(`${t}/live`, () => json({ items: s.buses.flatMap((b) => (b.morningTrip ? [b.morningTrip] : [])) })),
      http.get(`${t}/students/:studentId/bus`, ({ params }) => json({ bus: studentBusView(s, String(params.studentId)) })),
    ]
  }

  return [...identity, ...residential(), ...transport()]
}

/** The default dataset's handlers. */
export const peopleHandlers: HttpHandler[] = createPeopleHandlers()

/** Every method + path the handlers answer, for the coverage list in the report and the test. */
export const PEOPLE_ENDPOINTS: readonly string[] = createPeopleHandlers().map((h) => `${h.info.method} ${String(h.info.path)}`)
