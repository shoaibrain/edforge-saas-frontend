/**
 * The Staff profile's states on the US sample school (people-staff-staff-profile, design 2.0.2):
 * only the handlers that put the page in a state, served in front of the sample school's own
 * (test-utils/mocks/sample-school.ts). The design's left profile is Claire Greene, who resigned on
 * January 1, 2027: her login closed that day.
 *
 * Test only: never import this from application code.
 */

import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import { SAMPLE, staffDto, staffNamed } from '../../fixtures/sample-school'
import { STAFF_LEAVE, STAFF_LEAVE_HISTORY } from '../../fixtures/sample-school/day'

const CLAIRE = staffNamed('Claire Greene')
export const CLAIRE_LEFT_ON = '2027-01-01'

const staffRead = '/api/staff/:staffId'
const GRACE = staffNamed('Grace Holloway')
/** The pages that are the sample school as it is; the capture only needs the page's own address. */
const AS_IS = ['default', 'office', 'driver', 'teaches', 'leave', 'contact', 'details']

/** The profile's own people keep their drawn year on their own page too, where My leave draws another list. */
const drawnLeave = http.get('/api/staff/:staffId/leave', ({ params }) =>
  HttpResponse.json({ items: [...STAFF_LEAVE, ...STAFF_LEAVE_HISTORY].filter((l) => l.staffId === params.staffId), hasMore: false }),
)

export const sampleProfileScenarios: Record<string, HttpHandler[]> = {
  'people-staff-staff-profile:left': [
    drawnLeave,
    http.get(staffRead, ({ params }) =>
      params.staffId === CLAIRE.id
        ? HttpResponse.json({ ...staffDto(CLAIRE), employmentStatus: 'resigned', status: 'inactive', accessStatus: 'disabled', terminationDate: CLAIRE_LEFT_ON })
        : undefined,
    ),
  ],
  'people-staff-staff-profile:loading': [
    http.get(staffRead, async () => {
      await delay('infinite')
      return HttpResponse.json({})
    }),
  ],
  'people-staff-staff-profile:error': [http.get(staffRead, () => HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 }))],
  // The page is the default one; the test or capture takes the browser offline once it has opened.
  'people-staff-staff-profile:offline': [drawnLeave],
  ...Object.fromEntries(AS_IS.map((state) => [`people-staff-staff-profile:${state}`, [drawnLeave]])),
  // The nurse's page is drawn with no leave ahead, while the Leave month draws their Feb 25 training.
  'people-staff-staff-profile:nurse': [
    http.get('/api/staff/:staffId/leave', ({ params }) =>
      params.staffId === GRACE.id
        ? HttpResponse.json({ items: [...STAFF_LEAVE, ...STAFF_LEAVE_HISTORY].filter((l) => l.staffId === GRACE.id && l.startDate <= SAMPLE.now.date), hasMore: false })
        : undefined,
    ),
  ],
}
