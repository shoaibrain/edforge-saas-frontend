/**
 * Leave (people/leave/leave.html, design 2.0.2) on the US sample school: the states the approved
 * screen draws, each as the few reads it changes in front of the sample school
 * (test-utils/mocks/sample-school.ts), which answers everything else.
 *
 * Test only: never import this from application code.
 */
import { delay, http, HttpResponse, type RequestHandler } from 'msw'
import type { LeaveRequestResponseDto, SchoolLeaveListResponse } from '@aibrains/shared-types'
import { SAMPLE, name, relatedId } from '../fixtures/sample-school'
import { STAFF_LEAVE, at } from '../fixtures/sample-school/day'

const TODAY = SAMPLE.now.date
const leave = (answer: Parameters<typeof http.get>[1]) => http.get('/api/schools/:schoolId/leave', answer)

/** Fourteen requests waiting, the frame's three the oldest, and seven people away today. */
function bigLeave(): LeaveRequestResponseDto[] {
  const busy = new Set(STAFF_LEAVE.map((l) => l.staffId))
  const free = SAMPLE.staff.filter((p) => !busy.has(p.id))
  const extra = (i: number, over: Partial<LeaveRequestResponseDto>): LeaveRequestResponseDto => {
    const p = free[i]!
    const createdAt = at(TODAY, '09:00')
    return { ...STAFF_LEAVE[0]!, leaveId: relatedId(p.id, '1eaf0000'), staffId: p.id, staffName: name(p), leaveType: 'personal', durationType: 'full_day', totalDays: 1, createdAt, updatedAt: createdAt, ...over }
  }
  return [
    ...STAFF_LEAVE,
    ...Array.from({ length: 4 }, (_, i) => extra(i, { leaveType: 'sick', startDate: TODAY, endDate: TODAY, status: 'approved' })),
    ...Array.from({ length: 11 }, (_, i) => extra(4 + i, { startDate: '2027-03-09', endDate: '2027-03-09', status: 'pending', approvedByName: undefined })),
  ]
}

const listed = (items: readonly LeaveRequestResponseDto[]) =>
  leave(({ request }) => {
    const q = new URL(request.url).searchParams
    const [from, to, status] = [q.get('from') ?? '', q.get('to') ?? '9999', q.get('status')]
    return HttpResponse.json({ items: items.filter((l) => l.startDate <= to && l.endDate >= from && (!status || l.status === status)), truncated: false } as SchoolLeaveListResponse)
  })

export const leaveScenarios: Record<string, RequestHandler[]> = {
  'people-leave-leave:default': [],
  'people-leave-leave:students': [],
  'people-leave-leave:offline': [],
  'people-leave-leave:empty': [listed([])],
  'people-leave-leave:loading': [
    leave(async () => {
      await delay('infinite')
      return HttpResponse.json({})
    }),
  ],
  'people-leave-leave:error': [leave(() => HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 }))],
  'people-leave-leave:big': [listed(bigLeave())],
}
