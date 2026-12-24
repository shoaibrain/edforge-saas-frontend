/**
 * What the Calendar reads, as the approved screens draw it, over the sample school
 * (test-utils/mocks/sample-school answers the rest). A scenario is named
 * `shell-calendar:<persona>:<state>`: the server answers a sign-in with that person's own
 * lessons and bills.
 *
 * Test only: never import this from application code.
 */

import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import { SAMPLE } from '../fixtures/sample-school'
import { calendarBlockDtos, calendarDateDtos, familyInvoices, gradingPeriodDtos, leaveDto, schoolCalendarDto, shiftProfileDto, timetableDto, timetableRangeDto } from '../fixtures/sample-school/calendar'

const A = '/api/academics'
const S = '/api/schools/:schoolId'
const all = <T,>(items: readonly T[]) => HttpResponse.json({ items, hasMore: false })
const query = (request: Request) => new URL(request.url).searchParams

export const CALENDAR_STATES = ['default', 'loading', 'empty', 'error', 'offline', 'find', 'layers', 'quicklook', 'year', 'big'] as const
export type CalendarState = (typeof CALENDAR_STATES)[number]

export function sampleCalendarHandlers(persona?: string, state: CalendarState = 'default'): HttpHandler[] {
  const empty = state === 'empty'
  const year = schoolCalendarDto()
  return [
    http.get(`${A}/attendance/school-calendar`, async () => {
      if (state === 'loading') await delay('infinite')
      if (empty) return HttpResponse.json({ ...year, blocks: [], terms: [], exams: [], fees: [], days: year.days.map((day) => ({ date: day.date, weekday: day.weekday, calendarDate: day.calendarDate, isInstructionalDay: day.weekday % 6 !== 0, source: 'week' as const, ...(day.weekday % 6 === 0 && { reason: 'weekend' as const }) })) })
      // The fees come from Finance, and the year still answers when Finance doesn't.
      return HttpResponse.json(state === 'error' ? { ...year, fees: null } : year)
    }),
    http.get('/api/calendar-blocks', () => all(empty ? [] : calendarBlockDtos())),
    http.get(`${S}/calendar-dates`, ({ request }) => {
      const q = query(request)
      return all(empty ? [] : calendarDateDtos(q.get('from') ?? SAMPLE.year.startDate, q.get('to') ?? SAMPLE.year.endDate))
    }),
    http.get(`${S}/academic-years/:yearId/grading-periods`, () => all(empty ? [] : gradingPeriodDtos())),
    http.get(`${S}/shift-profile`, ({ request }) => HttpResponse.json(shiftProfileDto(query(request).get('date') ?? SAMPLE.now.date))),
    http.get(`${S}/leave`, ({ request }) => {
      const q = query(request)
      return HttpResponse.json(empty ? { items: [], truncated: false } : leaveDto(q.get('from') ?? SAMPLE.year.startDate, q.get('to') ?? SAMPLE.year.endDate))
    }),
    // The timetable is a view of the sections read; every other view is the class list's.
    http.get(`${A}/sections`, ({ request }) => {
      const q = query(request)
      if (q.get('view') !== 'timetable') return undefined
      const from = q.get('from')
      if (from) return HttpResponse.json(timetableRangeDto(from, q.get('to') ?? from, persona))
      const day = timetableDto(q.get('date') ?? SAMPLE.now.date, q.get('scope') === 'school' ? 'school' : 'me', persona)
      return HttpResponse.json(state === 'error' ? { ...day, coverUnavailable: true, periods: day.periods.map((period) => ({ ...period, cover: null, coverNeeded: null })) } : day)
    }),
    // Only a parent's sign-in is answered with a family's own bills.
    http.get('/api/finance/schools/:schoolId/invoices', () => (persona === 'parent' ? all(empty ? [] : familyInvoices()) : undefined)),
  ]
}

export function calendarScenario(name: string): HttpHandler[] | undefined {
  const [, persona, state] = name.split(':')
  const known = CALENDAR_STATES.find((each) => each === state)
  return persona && known ? sampleCalendarHandlers(persona, known) : undefined
}
