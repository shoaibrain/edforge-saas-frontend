/**
 * The sample school's staff day (Wednesday, February 10, 2027 at 10:48 AM), as the design's data
 * file tells it (sample-school/school.json `staffToday`): 44 of 48 are in, Allison Porter is off
 * sick, Ryan Doyle is at training until Friday the 12th, Jasmine Garcia has the morning off, and
 * Paige Lawson isn't in yet. The school is shut on February 15, 19 and 24. Two staff have no login
 * yet. Served over the sample school's own reads (test-utils/mocks/sample-school), with a staff
 * attendance day that a PUT replaces, so Mark in and Undo can be followed.
 *
 * Test only: never import this from application code.
 */

import { http, HttpResponse, type HttpHandler } from 'msw'
import type { LeaveRequestResponseDto, StaffAttendanceDayDto, StaffAttendanceEntryDto, StaffResponseDto } from '@aibrains/shared-types'
import { SAMPLE, staffDto, type SampleStaff } from '../../fixtures/sample-school'

const DAY = SAMPLE.now.date
const school = SAMPLE.school.id
const nameOf = (p: SampleStaff) => `${p.firstName} ${p.lastName}`
const byName = (name: string): SampleStaff => {
  const p = SAMPLE.staff.find((s) => nameOf(s) === name)
  if (!p) throw new Error(`The sample school has no staff member called ${name}`)
  return p
}

export const SAMPLE_DAY = {
  date: DAY,
  away: ['Allison Porter', 'Ryan Doyle', 'Jasmine Garcia'],
  notIn: 'Paige Lawson',
  noLogin: ['Elena Cooper', 'Gary Park'],
  /** What each person wrote when they asked: never shown on the Staff list (D-19). */
  reasons: ['Flu, the doctor says two days', 'Science leads course in Ridgeton', 'Dentist appointment'],
  closed: ['2027-02-15', '2027-02-19', '2027-02-24'],
} as const

const hex = (n: number) => n.toString(16).padStart(12, '0')
/** A login for everyone: the personas' own, a made-up one for the rest. */
const userIdOf = (p: SampleStaff) => SAMPLE.personas.find((x) => x.staffId === p.id)?.userId ?? `00000000-0000-4000-8000-${hex(SAMPLE.staff.indexOf(p) + 1)}`

/** The departments the approved prototype draws (People kit, K.STAFF); the rest have none on file. */
const DEPARTMENT: Record<string, string> = {
  'Margaret Whitfield': 'Leadership',
  'Daniel Okafor': 'Leadership',
  'Claire Greene': 'Upper School',
  'Ryan Doyle': 'Upper School',
  'Angelina Turner': 'Lower School',
  'Paul Rivera': 'Middle School',
  'Allison Porter': 'Lower School',
  'Kevin Doyle': 'Office',
  'Priscilla Nguyen': 'Student care',
  'Dominic Cooper': 'Upper School',
  'Grace Holloway': 'Student care',
  'Richard Brennan': 'Middle School',
  'Sabrina Morales': 'Library',
  'Nathan Lawson': 'Office',
  'Diane Sherman': 'Residence',
  'Robert Turner': 'Transport',
  'Paige Young': 'Middle School',
  'Stanley Chavez': 'Residence',
  'Laura Brooks': 'Early childhood',
  'Gary Patterson': 'Transport',
  'Rebecca Sanders': 'Upper School',
  'Walter Dawson': 'Transport',
  'Kyle Lindgren': 'Lower School',
  'Karen Turner': 'Student care',
  'Grace Rivera': 'Early childhood',
  'Mary Bennett': 'Transport',
  'Jasmine Garcia': 'Upper School',
}
const slug = (s: string) => s.toLowerCase().replace(/\W+/g, '-')

export function sampleDayStaffDto(p: SampleStaff): StaffResponseDto {
  const none = (SAMPLE_DAY.noLogin as readonly string[]).includes(nameOf(p))
  const dept = DEPARTMENT[nameOf(p)]
  return {
    ...staffDto(p),
    accessStatus: none ? 'none' : 'active',
    ...(none ? {} : { userId: userIdOf(p) }),
    ...(dept ? { departmentId: `dept-${slug(dept)}`, departmentName: dept } : {}),
  }
}

const STAMP = `${SAMPLE.year.startDate}T08:00:00.000Z`
function leave(i: number, name: string, over: Partial<LeaveRequestResponseDto>): LeaveRequestResponseDto {
  const p = byName(name)
  return {
    leaveId: `a1000000-0000-4000-8000-${hex(i + 1)}`,
    staffId: p.id,
    staffName: nameOf(p),
    tenantId: SAMPLE.tenant.id,
    schoolId: school,
    leaveType: 'sick',
    startDate: DAY,
    endDate: DAY,
    durationType: 'full_day',
    totalDays: 1,
    reason: SAMPLE_DAY.reasons[i],
    status: 'approved',
    approvedByName: 'Margaret Whitfield',
    createdAt: STAMP,
    updatedAt: STAMP,
    ...over,
  }
}

export const SAMPLE_LEAVE: LeaveRequestResponseDto[] = [
  leave(0, 'Allison Porter', { leaveType: 'sick' }),
  leave(1, 'Ryan Doyle', { leaveType: 'professional_development', endDate: '2027-02-12', totalDays: 3 }),
  leave(2, 'Jasmine Garcia', { leaveType: 'personal', durationType: 'half_day_am', totalDays: 0.5 }),
]

function firstDay(): StaffAttendanceDayDto {
  const out = new Set<string>([...SAMPLE_DAY.away, SAMPLE_DAY.notIn])
  const entries: StaffAttendanceEntryDto[] = SAMPLE.staff
    .filter((p) => !out.has(nameOf(p)))
    .map((p, i) => ({ staffId: p.id, status: 'present', checkIn: `08:${String(10 + (i % 45)).padStart(2, '0')}` }))
  return { schoolId: school, date: DAY, entries, markedBy: SAMPLE.personas[1].userId, markedByName: 'Margaret Whitfield', markedAt: `${DAY}T16:00:00.000Z`, version: 3 }
}

/** Who was on EdForge, minutes before 10:48 AM (0 = on now). Paige Lawson was last on yesterday. */
const SEEN_MIN: Record<string, number> = { 'Margaret Whitfield': 0, 'Daniel Okafor': 0, 'Claire Greene': 0, 'Rachel Bennett': 0, 'Angelina Turner': 12, 'Paul Rivera': 34, 'Paige Lawson': 18 * 60 + 38 }

export interface SampleDay {
  handlers: HttpHandler[]
  /** The day as the server holds it now. */
  day: () => StaffAttendanceDayDto
  /** Every PUT the page sent, in order. */
  puts: Array<{ entries: StaffAttendanceEntryDto[]; expectedVersion?: number }>
}

export function sampleDay(): SampleDay {
  let day = firstDay()
  const puts: SampleDay['puts'] = []
  const now = Date.parse(SAMPLE.now.iso)
  const handlers: HttpHandler[] = [
    http.get('/api/staff', () => HttpResponse.json({ items: SAMPLE.staff.map(sampleDayStaffDto), hasMore: false, total: SAMPLE.staff.length })),
    http.get('/api/staff/:staffId/leave', ({ params }) => HttpResponse.json({ items: SAMPLE_LEAVE.filter((l) => l.staffId === params.staffId) })),
    http.get('/api/schools/:schoolId/configuration', () => HttpResponse.json({ schoolId: school, schoolDays: [1, 2, 3, 4, 5], features: { staffAttendance: true } })),
    http.get('/api/schools/:schoolId/leave', () => HttpResponse.json({ items: SAMPLE_LEAVE, truncated: false })),
    http.get('/api/schools/:schoolId/calendar-dates', ({ request }) => {
      const url = new URL(request.url)
      const from = url.searchParams.get('startDate') ?? DAY
      const to = url.searchParams.get('endDate') ?? from
      const items = SAMPLE_DAY.closed.filter((d) => d >= from && d <= to).map((date) => ({ date, isHoliday: true, isInstructionalDay: false }))
      return HttpResponse.json({ items, hasMore: false })
    }),
    http.get('/api/schools/:schoolId/staff-attendance', ({ request }) => {
      const url = new URL(request.url)
      const from = url.searchParams.get('from') ?? DAY
      const to = url.searchParams.get('to') ?? from
      return HttpResponse.json({ enabled: true, days: day.date >= from && day.date <= to ? [day] : [] })
    }),
    http.put('/api/schools/:schoolId/staff-attendance/:date', async ({ request }) => {
      const body = (await request.json()) as SampleDay['puts'][number]
      puts.push(body)
      if (body.expectedVersion !== undefined && body.expectedVersion !== day.version) {
        return HttpResponse.json({ message: 'Someone saved this day first', code: 'STAFF_ATTENDANCE_VERSION_CONFLICT' }, { status: 409 })
      }
      day = { ...day, entries: body.entries, version: day.version + 1, markedAt: SAMPLE.now.iso }
      return HttpResponse.json(day)
    }),
    http.get('/api/users/summary', () =>
      HttpResponse.json({
        items: SAMPLE.staff
          .filter((p) => !(SAMPLE_DAY.noLogin as readonly string[]).includes(nameOf(p)))
          .map((p, i) => ({ userId: userIdOf(p), lastSeenAt: new Date(now - (SEEN_MIN[nameOf(p)] ?? 40 + (i % 50)) * 60_000 - 30_000).toISOString() })),
      }),
    ),
  ]
  return { handlers, day: () => day, puts }
}
