/**
 * The states the approved screens draw on the US sample school, beyond the school as it is:
 * `<screen id>:<state>` -> the handlers that answer before sampleSchoolHandlers does. What only
 * depends on the time of day (a trip running, a child on board) needs no handler here: the capture's
 * moment decides it (SAMPLE_DAYS in scripts/design-parity/common.ts).
 *
 * Test only: never import this from application code.
 */

import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import { SAMPLE, studentNamed, workspaceSettingsDto } from '../fixtures/sample-school'
import { at } from '../fixtures/sample-school/day'
import { MANY_EXAMS, examsFor } from '../fixtures/sample-school/exams'
import { studentListItem } from '../fixtures/sample-school/students'
import { childBus, tripAt } from '../fixtures/sample-school/transport'
import { CHANGED_BODY, DRAWN_NOTICE, drawnNotice, sampleTags } from '../fixtures/sample-school/notices'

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
const exams = (answer: Parameters<typeof http.get>[1]) => http.get('/api/academics/exams', answer)

/** The parent screens draw Ethan alone; only `two-children` shows both of Sarah Carter's children. */
const onlyEthan = http.get('/api/academics/students', () => HttpResponse.json({ items: [studentListItem(studentNamed('Ethan Carter'), 'office', new Set())], hasMore: false, total: 1 }))
const bus = (answer: Parameters<typeof http.get>[1]) => http.get(`${T}/students/:studentId/bus`, answer)

/** The moment and the last place the lost-signal states draw. */
export const SIGNAL_LOST = { driver: { now: at(TODAY, '08:20'), last: at(TODAY, '08:03') }, parent: { now: at(TODAY, '08:10'), last: at(TODAY, '08:03') } } as const

const NOTICE = 'final-notices-compose'
const drawn = (...args: Parameters<typeof drawnNotice>) => http.get(`/api/academics/notices/${DRAWN_NOTICE}`, () => HttpResponse.json(drawnNotice(...args)))
/**
 * The conflict: the live notice as it was opened, then, in the seconds after Save is refused, Daniel
 * Okafor's edit of 10:41 AM. Held by the time of the refusal, so every capture starts on the notice as opened.
 */
function changedUnderneath(): HttpHandler[] {
  let refusedAt = 0
  const refused = () => Date.now() - refusedAt < 10_000
  const live = { status: 'published' as const, updatedAt: '2027-02-10T15:00:00.000Z' }
  return [
    http.get(`/api/academics/notices/${DRAWN_NOTICE}`, () => HttpResponse.json(refused() ? drawnNotice('bus', { ...live, body: CHANGED_BODY, version: 4, updatedAt: '2027-02-10T17:41:00.000Z' }) : drawnNotice('bus', live))),
    http.patch(`/api/academics/notices/${DRAWN_NOTICE}`, () => {
      refusedAt = Date.now()
      return HttpResponse.json({ code: 'NOTICE_CHANGED', message: 'The notice changed' }, { status: 409 })
    }),
  ]
}
const noticesOff = http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: workspaceSettingsDto().regional, featureSwitches: { acadNotices: false } }))
const publishFails = http.patch(`/api/academics/notices/${DRAWN_NOTICE}`, () => HttpResponse.json({ message: 'unavailable' }, { status: 503 }))

export const sampleScenarios: Readonly<Record<string, readonly HttpHandler[]>> = {
  [`${NOTICE}:default`]: [drawn('bus')],
  [`${NOTICE}:scheduled`]: [drawn('scheduled')],
  [`${NOTICE}:staff`]: [drawn('staff')],
  [`${NOTICE}:too-large`]: [drawn('tag'), http.get('/api/academics/schools/:schoolId/tags', () => HttpResponse.json(sampleTags(3240)))],
  [`${NOTICE}:empty`]: [],
  [`${NOTICE}:loading`]: [http.get('/api/tenants/my/settings', held)],
  [`${NOTICE}:error`]: [drawn('bus'), publishFails],
  [`${NOTICE}:offline`]: [drawn('bus')],
  [`${NOTICE}:conflict`]: changedUnderneath(),
  [`${NOTICE}:off`]: [noticesOff],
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
