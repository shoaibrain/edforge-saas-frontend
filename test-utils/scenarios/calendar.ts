/**
 * What the Calendar reads, as the approved screens draw it, over the sample school
 * (test-utils/mocks/sample-school answers the rest). A scenario is named
 * `shell-calendar:<persona>:<state>`: the server answers a sign-in with that person's own
 * lessons and bills.
 *
 * Test only: never import this from application code.
 */

import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import { SAMPLE, sampleStudent, studentDto, workspaceSettingsDto } from '../fixtures/sample-school'
import { calendarBlockDtos, calendarDateDtos, calendarEventDtos, familyDueDtos, familyInvoices, gradingPeriodDtos, holidaySeedDto, leaveDto, schoolCalendarDto, shiftProfileDto, timetableDto, timetableRangeDto } from '../fixtures/sample-school/calendar'

const A = '/api/academics'
const S = '/api/schools/:schoolId'
const all = <T,>(items: readonly T[]) => HttpResponse.json({ items, hasMore: false })
const query = (request: Request) => new URL(request.url).searchParams

/**
 * `month` adds the weeks around the sample week, which only the approved month draws.
 * In `error` Finance doesn't answer; in `cover` the day can't say who is away.
 */
export const CALENDAR_STATES = ['default', 'month', 'loading', 'empty', 'error', 'cover', 'offline', 'find', 'layers', 'quicklook', 'year', 'big', 'saving', 'save-error'] as const
export type CalendarState = (typeof CALENDAR_STATES)[number]

export function sampleCalendarHandlers(persona?: string, state: CalendarState = 'default'): HttpHandler[] {
  const empty = state === 'empty'
  const year = schoolCalendarDto()
  // The approved Calendar draws its weeks from Sunday.
  const settings = workspaceSettingsDto()
  const regional = { ...settings.regional, defaultWeekStartsOn: 'sunday' as const }
  return [
    http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional, featureSwitches: { acadCalendarEventDetail: true, acadCalendarAddEvent: true, acadCalendarFamilyVisibility: true, acadAttendanceNudge: true } })),
    http.get('/api/tenants/:tenantId/settings', () => HttpResponse.json({ ...settings, regional })),
    http.get(`${A}/attendance/school-calendar`, async () => {
      if (state === 'loading') await delay('infinite')
      if (empty) return HttpResponse.json({ ...year, blocks: [], exams: [], fees: [], terms: year.terms?.map((term) => ({ ...term, examStartDate: undefined, examEndDate: undefined })), days: year.days.map((day) => ({ date: day.date, weekday: day.weekday, calendarDate: day.calendarDate, isInstructionalDay: day.weekday % 6 !== 0, source: 'week' as const, ...(day.weekday % 6 === 0 && { reason: 'weekend' as const }) })) })
      // The fees come from Finance, and the year still answers when Finance doesn't.
      return HttpResponse.json(state === 'error' ? { ...year, fees: null } : year)
    }),
    http.get('/api/calendar-blocks', () => all(empty ? [] : calendarBlockDtos())),
    http.get(`${S}/calendar-dates`, ({ request }) => {
      const q = query(request)
      return all(empty ? [] : calendarDateDtos(q.get('from') ?? SAMPLE.year.startDate, q.get('to') ?? SAMPLE.year.endDate, state === 'month'))
    }),
    http.get(`${S}/calendar-events`, ({ request }) => {
      const q = query(request)
      const [from, to] = [q.get('from')!, q.get('to')!]
      return HttpResponse.json({ schoolId: SAMPLE.school.id, from, to, items: empty ? [] : calendarEventDtos(from, to, state === 'month') })
    }),
    http.post(`${S}/calendar-events`, async ({ request }) => {
      if (state === 'saving') await delay('infinite')
      if (state === 'save-error') return HttpResponse.json({ message: 'Unavailable' }, { status: 503 })
      const event = (await request.json()) as Record<string, unknown>
      return HttpResponse.json({ eventKey: 'added', schoolId: SAMPLE.school.id, addedByMe: true, ...event }, { status: 201 })
    }),
    http.delete(`${S}/calendar-dates/:date/events/:key`, () => new HttpResponse(null, { status: 204 })),
    http.patch(`${S}/calendar-dates/:date`, async ({ request, params }) => HttpResponse.json({ date: params.date, ...((await request.json()) as object) })),
    http.get('/api/holiday-seeds', () => HttpResponse.json(holidaySeedDto())),
    http.get(`${S}/academic-years/:yearId/grading-periods`, () => all(gradingPeriodDtos())),
    http.get(`${S}/shift-profile`, ({ request }) => {
      const q = query(request)
      const from = q.get('from')
      if (!from) return HttpResponse.json(shiftProfileDto(q.get('date') ?? SAMPLE.now.date))
      const to = q.get('to')!
      const items = []
      for (let date = from; date <= to; date = new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) items.push(shiftProfileDto(date))
      return HttpResponse.json({ from, to, items })
    }),
    http.get(`${S}/leave`, ({ request }) => {
      const q = query(request)
      return HttpResponse.json(empty ? { items: [], truncated: false } : leaveDto(q.get('from') ?? SAMPLE.year.startDate, q.get('to') ?? SAMPLE.year.endDate))
    }),
    // The timetable is a view of the sections read; every other view is the class list's.
    http.get(`${A}/sections`, ({ request }) => {
      const q = query(request)
      if (q.get('view') !== 'timetable') return undefined
      const from = q.get('from')
      // Unnamed, the only person with lessons of their own is the student: a parent's sign-in never asks.
      if (from) return HttpResponse.json(timetableRangeDto(from, q.get('to') ?? from, persona ?? 'student'))
      const day = timetableDto(q.get('date') ?? SAMPLE.now.date, q.get('scope') === 'school' ? 'school' : 'me', persona)
      return HttpResponse.json(state === 'cover' ? { ...day, coverUnavailable: true, periods: day.periods.map((period) => ({ ...period, cover: null, coverNeeded: null })) } : day)
    }),
    // A parent is answered with their own children, a student with their own record.
    http.get(`${A}/students`, () => {
      const me = SAMPLE.personas.find((each) => each.id === persona)
      const own = persona === 'student' ? [me!.studentId!] : persona === 'parent' ? SAMPLE.families.find((family) => family.guardians.some((guardian) => guardian.id === me!.guardianId))!.studentIds : undefined
      return own ? all(own.map((studentId) => studentDto(sampleStudent(studentId)))) : undefined
    }),
    // Only a student or a guardian is answered with work due; a guardian's Calendar draws none.
    http.get(`${A}/classwork/due`, ({ request }) => {
      if (persona && persona !== 'student') return all([])
      const q = query(request)
      return all(empty ? [] : familyDueDtos().filter((item) => item.dueDate >= q.get('from')! && item.dueDate <= q.get('to')!))
    }),
    // Only a parent asks for a family's own bills; unnamed, the sign-in is a family's.
    http.get('/api/finance/schools/:schoolId/invoices', ({ request }) => {
      // One child's bills are the frame's figure on Fees, which the school's own records answer.
      if (query(request).has('studentId')) return undefined
      if (state === 'error') return HttpResponse.json({ message: 'Unavailable' }, { status: 503 })
      if (empty) return all([])
      return !persona || persona === 'parent' ? all(familyInvoices()) : undefined
    }),
  ]
}

export function calendarScenario(name: string): HttpHandler[] | undefined {
  const [, persona, state] = name.split(':')
  const known = CALENDAR_STATES.find((each) => each === state)
  // No persona (`shell-calendar::<state>`): the school answers the person's own reads by who is signed in.
  return persona !== undefined && known ? sampleCalendarHandlers(persona || undefined, known) : undefined
}
