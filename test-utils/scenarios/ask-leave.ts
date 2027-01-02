/**
 * Ask for leave (people/leave/ask-for-leave.html, design 2.0.7) on the US sample school: one person's
 * own leave before they ask, and the server's answer to the ask and to taking it back. The frame draws
 * the same days for every persona. Each call starts a new year, so no capture sees another's request.
 *
 * Test only: never import this from application code.
 */
import { http, HttpResponse, type RequestHandler } from 'msw'
import { createLeaveRequestWithValidationSchema, type LeaveRequestResponseDto } from '@aibrains/shared-types'
import { SAMPLE, name, relatedId, sampleStaff } from '../fixtures/sample-school'
import { at, daysBetween, isSchoolDay } from '../fixtures/sample-school/day'

const STATES = ['default', 'empty', 'pick-dates', 'types', 'offline', 'save-error', 'sent', 'undone']

type Row = Pick<LeaveRequestResponseDto, 'leaveType' | 'startDate' | 'endDate' | 'durationType' | 'status' | 'createdAt'> & Partial<LeaveRequestResponseDto>
const request = (staffId: string, id: string, row: Row): LeaveRequestResponseDto => {
  const days = daysBetween(row.startDate, row.endDate).filter(isSchoolDay).length
  return {
    leaveId: relatedId(staffId, id), staffId, staffName: name(sampleStaff(staffId)), tenantId: SAMPLE.tenant.id, schoolId: SAMPLE.school.id,
    totalDays: row.durationType === 'full_day' ? days : 0.5, updatedAt: row.createdAt, ...row,
  }
}

/** Seven school days taken and three approved in March, as the frame's page behind the panel says. */
const before = (staffId: string): LeaveRequestResponseDto[] =>
  [
    ['annual', '2026-12-14', '2026-12-17', '2026-12-01', '2026-12-02'] as const,
    ['personal', '2027-02-02', '2027-02-04', '2027-01-27', '2027-01-28'] as const,
    ['annual', '2027-03-23', '2027-03-25', '2027-01-25', '2027-01-26'] as const,
  ].map(([leaveType, startDate, endDate, asked, approved], i) =>
    request(staffId, `0a5c1ea${i}`, {
      leaveType, startDate, endDate, durationType: 'full_day', status: 'approved', createdAt: at(asked, '08:00'),
      approvedByName: SAMPLE.school.principal, approvedAt: at(approved, '09:00'),
    }),
  )

export function askLeaveScenario(scenario: string): RequestHandler[] | undefined {
  const state = scenario.replace('people-leave-ask-for-leave:', '')
  if (!STATES.includes(state)) return undefined
  let asked: LeaveRequestResponseDto | undefined
  return [
    http.get('/api/staff/:staffId/leave', ({ params }) => HttpResponse.json({ items: [...before(String(params.staffId)), ...(asked ? [asked] : [])], hasMore: false })),
    http.post('/api/staff/:staffId/leave', async ({ params, request: sent }) => {
      if (state === 'save-error') return HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 })
      const body = createLeaveRequestWithValidationSchema.safeParse(await sent.json())
      if (!body.success) return HttpResponse.json({ statusCode: 400, message: body.error.issues[0]?.message }, { status: 400 })
      const { leaveType, startDate, endDate, durationType, reason } = body.data
      asked = request(String(params.staffId), '0a5c1eaf', { leaveType, startDate, endDate, durationType, reason, status: 'pending', createdAt: at(SAMPLE.now.date, '09:41') })
      return HttpResponse.json(asked, { status: 201 })
    }),
    http.patch('/api/staff/:staffId/leave/:leaveId/cancel', ({ params }) => {
      if (asked?.leaveId !== params.leaveId) return HttpResponse.json({ statusCode: 404, message: 'Leave request not found' }, { status: 404 })
      const cancelled: LeaveRequestResponseDto = { ...asked!, status: 'cancelled' }
      asked = undefined
      return HttpResponse.json(cancelled)
    }),
  ]
}

/**
 * Take it back (people/leave/leave.html, design 2.0.20): My leave with a request still waiting. For
 * `take-back-late` the request is approved between the page's read and the one the confirm makes.
 */
export function takeBackScenario(state: 'take-back' | 'taken-back' | 'take-back-error' | 'take-back-late'): RequestHandler[] {
  let reads = 0
  let gone = false
  const asked = (staffId: string) =>
    request(staffId, '0a5c1eaf', { leaveType: 'personal', startDate: '2027-02-18', endDate: '2027-02-18', durationType: 'full_day', status: 'pending', createdAt: at(SAMPLE.now.date, '09:41') })
  return [
    http.get('/api/staff/:staffId/leave', ({ params }) => {
      const staffId = String(params.staffId)
      const late = state === 'take-back-late' && reads++ > 0
      const waiting: LeaveRequestResponseDto = late ? { ...asked(staffId), status: 'approved', approvedByName: SAMPLE.school.principal, approvedAt: at(SAMPLE.now.date, '09:42') } : asked(staffId)
      return HttpResponse.json({ items: [...before(staffId), ...(gone ? [] : [waiting])], hasMore: false })
    }),
    http.patch('/api/staff/:staffId/leave/:leaveId/cancel', ({ params }) => {
      if (state === 'take-back-error') return HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 })
      gone = true
      return HttpResponse.json({ ...asked(String(params.staffId)), status: 'cancelled' })
    }),
  ]
}
