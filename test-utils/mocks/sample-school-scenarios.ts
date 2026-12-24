/**
 * The states the approved screens draw on the US sample school, beyond the school as it is:
 * `<screen id>:<state>` -> the handlers that answer before sampleSchoolHandlers does. What only
 * depends on the time of day (a trip running, a child on board) needs no handler here: the capture's
 * moment decides it (SAMPLE_DAYS in scripts/design-parity/common.ts).
 *
 * Test only: never import this from application code.
 */

import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import { SAMPLE, studentNamed } from '../fixtures/sample-school'
import { at, attendanceOverview, sectionsSummary } from '../fixtures/sample-school/day'
import { MANY_EXAMS, examsFor } from '../fixtures/sample-school/exams'
import { studentListItem } from '../fixtures/sample-school/students'
import { childBus, tripAt } from '../fixtures/sample-school/transport'

const T = '/api/academics/transport'
const TODAY = SAMPLE.now.date
const held = async () => {
  await delay('infinite')
  return HttpResponse.json({})
}
const noNetwork = () => HttpResponse.error()

const DRIVER = 'people-transport-driver-trip'
const PARENT = 'people-transport-parent-bus'
const EXAMS = 'academics-exams-list'
const TODAY_PAGE = 'shell-today-today'
const A = '/api/academics'
const failed = (what: string) => () => HttpResponse.json({ message: `${what} could not be read` }, { status: 500 })
const exams = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/exams', answer)

/** The parent screens draw Ethan alone; only `two-children` shows both of Sarah Carter's children. */
const onlyEthan = http.get('/api/academics/students', () => HttpResponse.json({ items: [studentListItem(studentNamed('Ethan Carter'), 'office', new Set())], hasMore: false, total: 1 }))
const bus = (answer: Parameters<typeof http.get>[1]) => http.get(`${T}/students/:studentId/bus`, answer)

/** The moment and the last place the lost-signal states draw. */
export const SIGNAL_LOST = { driver: { now: at(TODAY, '08:20'), last: at(TODAY, '08:03') }, parent: { now: at(TODAY, '08:10'), last: at(TODAY, '08:03') } } as const

/** A quiet morning: every class took attendance, no leave is waiting, every exam paper is written. */
const QUIET_MORNING: readonly HttpHandler[] = [
  http.get(`${A}/sections/summary`, () => {
    const day = sectionsSummary()
    return HttpResponse.json({ ...day, items: day.items.map((c) => ({ ...c, attendance: { recordedCount: c.studentCount, byStatus: { present: c.studentCount }, state: 'complete' as const } })) })
  }),
  http.get(`${A}/attendance/overview`, () => {
    const o = attendanceOverview()
    const sections = o.sectionCompletion.sections.map((x) => ({ ...x, recordedCount: x.studentCount }))
    const recorded = sections.filter((x) => x.keepsDailyRegister).reduce((n, x) => n + x.studentCount, 0)
    return HttpResponse.json({ ...o, todaySummary: { ...o.todaySummary, totalRecorded: recorded, present: recorded - o.todaySummary.absent }, sectionCompletion: { ...o.sectionCompletion, sections } })
  }),
  http.get('/api/schools/:schoolId/leave', ({ request }) => (new URL(request.url).searchParams.get('status') === 'pending' ? HttpResponse.json({ items: [], truncated: false }) : undefined)),
  http.get(`${A}/sections`, ({ request }) => (new URL(request.url).searchParams.get('view') === 'attention' ? HttpResponse.json({ schoolId: SAMPLE.school.id, academicYearId: SAMPLE.year.id, checkedDates: [TODAY], unchecked: [], items: [] }) : undefined)),
]

export const sampleScenarios: Readonly<Record<string, readonly HttpHandler[]>> = {
  [`${TODAY_PAGE}:loading`]: [http.get(`${A}/sections`, ({ request }) => (new URL(request.url).searchParams.get('view') === 'timetable' ? held() : undefined))],
  [`${TODAY_PAGE}:empty`]: QUIET_MORNING,
  // The office's Today can't read the payments; a leader's can't read the staff's marks.
  [`${TODAY_PAGE}:error`]: [
    http.get('/api/finance/schools/:schoolId/payments/summary', ({ request }) => {
      const q = new URL(request.url).searchParams
      return q.get('from') === q.get('to') ? failed('Payments')() : undefined
    }),
    http.get('/api/schools/:schoolId/staff-attendance', failed('Staff attendance')),
  ],

  [`${DRIVER}:default`]: [],
  [`${DRIVER}:before`]: [],
  [`${DRIVER}:delay`]: [],
  [`${DRIVER}:done`]: [],
  [`${DRIVER}:stand-in`]: [],
  [`${DRIVER}:stopped`]: [],
  // "Location isn't sending from either phone": the server's last place is 17 minutes old.
  [`${DRIVER}:error`]: [http.get(`${T}/live`, () => HttpResponse.json({ items: [tripAt(SIGNAL_LOST.driver.now, SIGNAL_LOST.driver.last)] }))],
  // The trip was read before the signal went; the places sent since don't arrive.
  [`${DRIVER}:offline`]: [http.post(`${T}/routes/:routeId/trips/:tripId/locations`, noNetwork)],
  [`${DRIVER}:loading`]: [http.get(`${T}/*`, held)],

  [`${PARENT}:default`]: [onlyEthan],
  [`${PARENT}:afternoon`]: [onlyEthan],
  [`${PARENT}:late`]: [onlyEthan],
  [`${PARENT}:not-riding`]: [onlyEthan],
  [`${PARENT}:offline`]: [onlyEthan],
  [`${PARENT}:on-board`]: [onlyEthan],
  [`${PARENT}:two-children`]: [],
  // "Last update at Maple Avenue, 8:03 AM."
  [`${PARENT}:error`]: [onlyEthan, bus(({ params }) => HttpResponse.json({ bus: childBus(String(params.studentId), SIGNAL_LOST.parent.now, tripAt(SIGNAL_LOST.parent.now, SIGNAL_LOST.parent.last)) }))],
  [`${PARENT}:no-bus`]: [onlyEthan, bus(() => HttpResponse.json({ bus: null }))],
  [`${PARENT}:loading`]: [onlyEthan, bus(held)],

  [`${EXAMS}:default`]: [],
  [`${EXAMS}:big`]: [exams(({ request }) => HttpResponse.json({ items: examsFor('admin', new URL(request.url), MANY_EXAMS), hasMore: false }))],
  [`${EXAMS}:empty`]: [exams(() => HttpResponse.json({ items: [], hasMore: false }))],
  [`${EXAMS}:error`]: [exams(() => HttpResponse.json({ message: 'Exams could not be read' }, { status: 500 }))],
  [`${EXAMS}:loading`]: [exams(held)],
}
