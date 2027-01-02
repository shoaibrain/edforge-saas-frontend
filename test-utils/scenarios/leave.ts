/**
 * Leave (people/leave/leave.html, design 2.0.4) on the US sample school: the states the approved
 * screen draws, each as the few reads it changes in front of the sample school
 * (test-utils/mocks/sample-school.ts), which answers everything else.
 *
 * Test only: never import this from application code.
 */
import { delay, http, HttpResponse, type RequestHandler } from 'msw'
import { createLeaveRequestWithValidationSchema, rejectLeaveSchema, type LeaveRequestResponseDto, type SchoolLeaveListResponse } from '@aibrains/shared-types'
import { SAMPLE, name, relatedId, sampleStaff, staffNamed } from '../fixtures/sample-school'
import { STAFF_LEAVE, at, daysBetween, isSchoolDay } from '../fixtures/sample-school/day'
import { takeBackScenario } from './ask-leave'

const leave = (answer: Parameters<typeof http.get>[1]) => http.get('/api/schools/:schoolId/leave', answer)

type Type = LeaveRequestResponseDto['leaveType']
/** One person's leave in 2027, "02-12" to "02-16"; waiting when it says when they asked. */
function request(who: string, leaveType: Type, from: string, to: string, askedAt?: string): LeaveRequestResponseDto {
  const p = staffNamed(who)
  const [startDate, endDate] = [`2027-${from}`, `2027-${to}`]
  const createdAt = askedAt ?? at('2027-01-25', '08:00')
  return {
    ...STAFF_LEAVE[0]!, leaveId: relatedId(p.id, `1e${from.replace('-', '')}${askedAt ? 'a0' : 'b0'}`), staffId: p.id, staffName: name(p), leaveType, durationType: 'full_day', reason: undefined,
    startDate, endDate, totalDays: daysBetween(startDate, endDate).filter(isSchoolDay).length, createdAt, updatedAt: createdAt,
    ...(askedAt ? { status: 'pending', approvedByName: undefined } : { status: 'approved' }),
  }
}

/** Approved leave in March, as the next month draws it. */
const MARCH = [
  request('Laura Brooks', 'annual', '03-01', '03-02'),
  request('Walter Dawson', 'professional_development', '03-08', '03-09'),
  request('Grace Rivera', 'annual', '03-23', '03-25'),
  request('Claire Greene', 'annual', '03-23', '03-25'),
]

/** Fourteen waiting, as the frame lists them (the oldest ask first), and the day of February each asked. */
const ASKING: ReadonlyArray<readonly [string, Type, string, string, string]> = [
  ['Angelina Turner', 'personal', '02-12', '02-16', '04'],
  ['Stanley Chavez', 'annual', '02-17', '02-18', '05'],
  ['Paul Rivera', 'personal', '02-22', '02-23', '05'],
  ['Kyle Lindgren', 'annual', '02-25', '02-26', '06'],
  ['Kevin Doyle', 'personal', '02-16', '02-16', '06'],
  ['Richard Brennan', 'annual', '02-17', '02-18', '07'],
  ['Dominic Cooper', 'sick', '02-22', '02-22', '07'],
  ['Mary Bennett', 'personal', '02-25', '02-25', '08'],
  ['Diane Sherman', 'personal', '02-23', '02-23', '08'],
  ['Laura Brooks', 'annual', '02-26', '02-26', '09'],
  ['Sabrina Morales', 'personal', '02-18', '02-18', '09'],
  ['Karen Turner', 'annual', '02-25', '02-26', '09'],
  ['Allison Porter', 'personal', '02-17', '02-17', '10'],
  ['Claire Greene', 'personal', '02-18', '02-18', '10'],
]

/**
 * Those fourteen, seven away today, and enough approved leave to make each day's drawn count. The frame's
 * last four away today are behind "4 more": they are people whose names come after the three it shows.
 */
const BIG: readonly LeaveRequestResponseDto[] = [
  ...STAFF_LEAVE.filter((l) => l.status === 'approved'),
  ...ASKING.map(([who, type, from, to, day], i) => request(who, type, from, to, at(`2027-02-${day}`, `07:${10 + i}`))),
  request('Rebecca Sanders', 'annual', '02-10', '02-10'),
  request('Nathan Lawson', 'sick', '02-10', '02-10'),
  request('Laura Brooks', 'family_medical', '02-10', '02-10'),
  request('Stanley Chavez', 'professional_development', '02-10', '02-10'),
  request('Robert Turner', 'personal', '02-11', '02-12'),
  request('Gary Patterson', 'personal', '02-12', '02-12'),
  request('Nicole Doyle', 'personal', '02-16', '02-18'),
  request('Dale Turner', 'annual', '02-17', '02-18'),
  request('Bella Rivera', 'annual', '02-22', '02-23'),
  request('Mark Bishop', 'sick', '02-22', '02-22'),
  request('George Kim', 'personal', '02-25', '02-25'),
]

const listed = (items: readonly LeaveRequestResponseDto[]) =>
  leave(({ request: asked }) => {
    const q = new URL(asked.url).searchParams
    const [from, to, status] = [q.get('from') ?? '', q.get('to') ?? '9999', q.get('status')]
    return HttpResponse.json({ items: items.filter((l) => l.startDate <= to && l.endDate >= from && (!status || l.status === status)), truncated: false } as SchoolLeaveListResponse)
  })

const RECORD_STATES = ['default', 'empty', 'pick-dates', 'half-day', 'several-days', 'typing', 'types', 'saved', 'undone', 'save-error', 'offline']

/**
 * Record leave (people/leave/record-leave.html): the server keeps the leave a leader records and approves,
 * and takes it back. The page behind the panel stays as it was read. Each call starts afresh.
 */
export function recordLeaveScenario(scenario: string): RequestHandler[] | undefined {
  const state = scenario.replace('people-leave-record-leave:', '')
  if (!RECORD_STATES.includes(state)) return undefined
  let made: LeaveRequestResponseDto | undefined
  const missing = () => HttpResponse.json({ statusCode: 404, message: 'Leave request not found' }, { status: 404 })
  return [
    http.get('/api/staff/:staffId/leave', ({ params }) => HttpResponse.json({ items: made?.staffId === params.staffId ? [made] : [], hasMore: false })),
    http.post('/api/staff/:staffId/leave', async ({ params, request: sent }) => {
      if (state === 'save-error') return HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 })
      const body = createLeaveRequestWithValidationSchema.safeParse(await sent.json())
      if (!body.success) return HttpResponse.json({ statusCode: 400, message: body.error.issues[0]?.message }, { status: 400 })
      const { leaveType, startDate, endDate, durationType, reason } = body.data
      const staffId = String(params.staffId)
      made = {
        ...STAFF_LEAVE[0]!, leaveId: relatedId(staffId, '5ec00000'), staffId, staffName: name(sampleStaff(staffId)), leaveType, startDate, endDate, durationType, reason, status: 'pending', approvedByName: undefined, approvedAt: undefined,
        totalDays: durationType === 'full_day' ? daysBetween(startDate, endDate).filter(isSchoolDay).length : 0.5, createdAt: at(SAMPLE.now.date, '09:41'), updatedAt: at(SAMPLE.now.date, '09:41'),
      }
      return HttpResponse.json(made, { status: 201 })
    }),
    http.patch('/api/staff/:staffId/leave/:leaveId/approve', ({ params }) => {
      if (made?.leaveId !== params.leaveId) return missing()
      made = { ...made!, status: 'approved', approvedAt: at(SAMPLE.now.date, '09:41') }
      return HttpResponse.json(made)
    }),
    http.patch('/api/staff/:staffId/leave/:leaveId/cancel', ({ params }) => {
      if (made?.leaveId !== params.leaveId) return missing()
      const cancelled: LeaveRequestResponseDto = { ...made!, status: 'cancelled' }
      made = undefined
      return HttpResponse.json(cancelled)
    }),
  ]
}

const DECIDE_STATES = ['default', 'no-cover', 'approved', 'turn-down', 'turned-down', 'readonly', 'save-error', 'offline']
const ASKED = STAFF_LEAVE.find((l) => l.staffName === 'Angelina Turner')!

/**
 * Decide a request (people/leave/decide-leave.html): why she asks and the three days she has had this year,
 * as the frame says, and the server's answer to approving or turning it down, which needs a reason.
 */
export function decideLeaveScenario(scenario: string): RequestHandler[] | undefined {
  const state = scenario.replace('people-leave-decide-leave:', '')
  if (!DECIDE_STATES.includes(state)) return undefined
  const ask: LeaveRequestResponseDto = { ...ASKED, reason: 'My sister’s wedding in Boulder. I travel on Friday morning.' }
  const year = [ask, ...[['2026-12-10', '2026-12-10'], ['2027-01-14', '2027-01-15']].map(([startDate, endDate], i): LeaveRequestResponseDto => ({ ...ASKED, leaveId: relatedId(ASKED.staffId, `dec0000${i}`), startDate: startDate!, endDate: endDate!, leaveType: 'sick', status: 'approved' }))]
  const answer = (status: LeaveRequestResponseDto['status']) => () => (state === 'save-error' ? HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 }) : HttpResponse.json({ ...ask, status }))
  return [
    listed(STAFF_LEAVE.map((l) => (l.leaveId === ask.leaveId ? ask : l))),
    http.get('/api/staff/:staffId/leave', () => HttpResponse.json({ items: year, hasMore: false })),
    http.patch('/api/staff/:staffId/leave/:leaveId/approve', answer('approved')),
    http.patch('/api/staff/:staffId/leave/:leaveId/reject', async ({ request }) => {
      const body = rejectLeaveSchema.safeParse(await request.json())
      return body.success ? answer('rejected')() : HttpResponse.json({ statusCode: 400, message: body.error.issues[0]?.message }, { status: 400 })
    }),
  ]
}

export const leaveScenarios: Record<string, RequestHandler[]> = {
  'people-leave-leave:default': [],
  'people-leave-leave:students': [],
  'people-leave-leave:mine': [],
  'people-leave-leave:everyone': [],
  'people-leave-leave:list': [],
  'people-leave-leave:march': [listed([...STAFF_LEAVE, ...MARCH])],
  'people-leave-leave:none-waiting': [listed(STAFF_LEAVE.filter((l) => l.status === 'approved'))],
  'people-leave-leave:offline': [],
  'people-leave-leave:empty': [listed([])],
  'people-leave-leave:loading': [
    leave(async () => {
      await delay('infinite')
      return HttpResponse.json({})
    }),
  ],
  'people-leave-leave:error': [leave(() => HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 }))],
  'people-leave-leave:big': [listed(BIG)],
  get 'people-leave-leave:take-back'() { return takeBackScenario('take-back') },
  get 'people-leave-leave:taken-back'() { return takeBackScenario('taken-back') },
  get 'people-leave-leave:take-back-error'() { return takeBackScenario('take-back-error') },
  get 'people-leave-leave:take-back-late'() { return takeBackScenario('take-back-late') },
}
