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
import { at } from '../fixtures/sample-school/day'
import { MANY_EXAMS, examsFor } from '../fixtures/sample-school/exams'
import { SCIENCE_SCORES_ALL } from '../fixtures/sample-school/scores'
import { studentListItem } from '../fixtures/sample-school/students'
import { childBus, tripAt } from '../fixtures/sample-school/transport'
import { scoresAsked } from './sample-school'
import { coverHandlers, drawnOffer } from './sample-school-cover'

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
const SCORES = 'academics-classes-marks'
const COVER = 'academics-timetable-cover'
const coverFails = (status = 500) => HttpResponse.json({ message: 'The cover could not be saved' }, { status })
const scores = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/exams/:examId/scores', answer)
const exams = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/exams', answer)

/** The parent screens draw Ethan alone; only `two-children` shows both of Sarah Carter's children. */
const onlyEthan = http.get('/api/academics/students', () => HttpResponse.json({ items: [studentListItem(studentNamed('Ethan Carter'), 'office', new Set())], hasMore: false, total: 1 }))
const bus = (answer: Parameters<typeof http.get>[1]) => http.get(`${T}/students/:studentId/bus`, answer)

/** The moment and the last place the lost-signal states draw. */
export const SIGNAL_LOST = { driver: { now: at(TODAY, '08:20'), last: at(TODAY, '08:03') }, parent: { now: at(TODAY, '08:10'), last: at(TODAY, '08:03') } } as const

export const sampleScenarios: Readonly<Record<string, readonly HttpHandler[]>> = {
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

  [`${SCORES}:default`]: [],
  [`${SCORES}:empty`]: [scores(() => HttpResponse.json({ items: [], hasMore: false }))],
  [`${SCORES}:done`]: [scores(({ request }) => HttpResponse.json(scoresAsked(SCIENCE_SCORES_ALL, new URL(request.url))))],
  [`${SCORES}:error`]: [scores(() => HttpResponse.json({ message: 'Scores could not be read' }, { status: 500 }))],
  [`${SCORES}:loading`]: [scores(held)],

  [`${COVER}:default`]: [],
  // Elena Cooper was asked at 10:48 AM and hasn't answered.
  [`${COVER}:asked`]: coverHandlers({ persona: 'admin', offers: [drawnOffer('asked')] }),
  // Elena Cooper took it at 10:48 AM.
  [`${COVER}:covered`]: coverHandlers({ persona: 'admin', offers: [drawnOffer('covered')] }),
  // The sheet as it was read; the browser is offline from then on (the capture's steps turn it off).
  [`${COVER}:offline`]: [],
  // Assign was pressed and the server didn't take it (the capture presses Assign).
  [`${COVER}:save-error`]: [http.post('/api/academics/cover-offers', () => coverFails()), http.patch('/api/academics/cover-offers/:offerId', () => coverFails())],
  [`${COVER}:error`]: [http.get('/api/academics/cover-offers', ({ request }) => (new URL(request.url).searchParams.get('view') === 'free' ? coverFails() : undefined))],
  [`${COVER}:loading`]: [http.get('/api/academics/cover-offers', held)],
  [`${COVER}:no-access`]: [http.get('/api/academics/cover-offers', () => HttpResponse.json({ code: 'COVER_LEADERS_ONLY', message: 'Only leaders can arrange cover' }, { status: 403 }))],
}
