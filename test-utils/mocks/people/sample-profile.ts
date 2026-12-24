/**
 * The Staff profile's states on the US sample school (people-staff-staff-profile, design 2.0.2):
 * only the handlers that put the page in a state, served in front of the sample school's own
 * (test-utils/mocks/sample-school.ts). The design's left profile is Claire Greene, who resigned on
 * January 1, 2027: her login closed that day.
 *
 * Test only: never import this from application code.
 */

import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import { staffDto, staffNamed } from '../../fixtures/sample-school'

const CLAIRE = staffNamed('Claire Greene')
export const CLAIRE_LEFT_ON = '2027-01-01'

const staffRead = '/api/staff/:staffId'

export const sampleProfileScenarios: Record<string, HttpHandler[]> = {
  'people-staff-staff-profile:left': [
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
  'people-staff-staff-profile:offline': [],
}
