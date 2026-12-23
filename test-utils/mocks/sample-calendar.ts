/**
 * MSW handlers for the sample school's calendar (test-utils/fixtures/sample-school/calendar):
 * everything the Calendar page reads. `persona` is who is signed in, for the reads the server
 * answers with the caller's own lessons and bills.
 *
 * Test only: never import this from application code.
 */

import { http, HttpResponse, type HttpHandler } from 'msw'
import { SAMPLE } from '../fixtures/sample-school'
import {
  calendarBlockDtos,
  calendarDateDtos,
  classPeriodDtos,
  familyInvoices,
  gradingPeriodDtos,
  leaveDto,
  schoolCalendarDto,
  sectionsSummaryDto,
  shiftProfileDto,
  timetableDto,
  timetableRangeDto,
} from '../fixtures/sample-school/calendar'

const A = '/api/academics'
const S = '/api/schools/:schoolId'
const all = <T,>(items: readonly T[]) => HttpResponse.json({ items, hasMore: false })
const query = (request: Request) => new URL(request.url).searchParams

export function sampleCalendarHandlers(persona?: string): HttpHandler[] {
  return [
    http.get(`${A}/attendance/school-calendar`, () => HttpResponse.json(schoolCalendarDto())),
    http.get('/api/calendar-blocks', () => all(calendarBlockDtos())),
    http.get(`${S}/calendar-dates`, ({ request }) => {
      const q = query(request)
      return all(calendarDateDtos(q.get('from') ?? SAMPLE.year.startDate, q.get('to') ?? SAMPLE.year.endDate))
    }),
    http.get(`${S}/academic-years/:yearId/grading-periods`, () => all(gradingPeriodDtos())),
    http.get(`${S}/class-periods`, () => all(classPeriodDtos())),
    http.get(`${S}/shift-profile`, ({ request }) => HttpResponse.json(shiftProfileDto(query(request).get('date') ?? SAMPLE.now.date))),
    http.get(`${S}/leave`, ({ request }) => {
      const q = query(request)
      return HttpResponse.json(leaveDto(q.get('from') ?? SAMPLE.year.startDate, q.get('to') ?? SAMPLE.year.endDate))
    }),
    http.get(`${A}/sections/summary`, ({ request }) => HttpResponse.json(sectionsSummaryDto(query(request).get('date') ?? SAMPLE.now.date))),
    // The timetable is a view of the sections read; every other view is the class list's.
    http.get(`${A}/sections`, ({ request }) => {
      const q = query(request)
      if (q.get('view') !== 'timetable') return undefined
      const from = q.get('from')
      if (from) return HttpResponse.json(timetableRangeDto(from, q.get('to') ?? from, persona))
      return HttpResponse.json(timetableDto(q.get('date') ?? SAMPLE.now.date, q.get('scope') === 'school' ? 'school' : 'me', persona))
    }),
    // Only a parent's sign-in is answered with a family's own bills.
    http.get('/api/finance/schools/:schoolId/invoices', () => (persona === 'parent' ? all(familyInvoices()) : undefined)),
  ]
}
