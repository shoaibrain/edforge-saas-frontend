/**
 * Staff (people/staff/staff.html, design 2.0.2) on the US sample school: the states the approved
 * screen draws, each as the few reads it changes in front of the sample school
 * (test-utils/mocks/sample-school.ts), which answers everything else. A state the person reaches
 * by pressing a preset or typing reads the school as it is, so it has no handlers of its own.
 *
 * Test only: never import this from application code.
 */
import { delay, http, HttpResponse, type RequestHandler } from 'msw'
import { SAMPLE } from '../fixtures/sample-school'
import { staffAttendanceDay } from '../fixtures/sample-school/day'

const STATES = ['default', 'in-today', 'on-leave', 'not-marked', 'cant-sign-in', 'filtered', 'offline', 'big'] as const

/** Everyone in: the day marks all 48 present and nobody has leave today. */
function allIn(): RequestHandler[] {
  const day = staffAttendanceDay()
  return [
    http.get('/api/schools/:schoolId/staff-attendance', () => HttpResponse.json({ enabled: true, days: [{ ...day, entries: SAMPLE.staff.map((p) => ({ staffId: p.id, status: 'present', checkIn: '08:30' })) }] })),
    http.get('/api/schools/:schoolId/leave', () => HttpResponse.json({ items: [], truncated: false })),
    http.get('/api/staff/:staffId/leave', () => HttpResponse.json({ items: [], hasMore: false })),
  ]
}

export const staffScenarios: Record<string, RequestHandler[]> = {
  ...Object.fromEntries(STATES.map((s) => [`people-staff-staff:${s}`, []])),
  'people-staff-staff:all-in': allIn(),
  'people-staff-staff:empty': [http.get('/api/staff', () => HttpResponse.json({ items: [], hasMore: false, total: 0 }))],
  'people-staff-staff:loading': [
    http.get('/api/staff', async () => {
      await delay('infinite')
      return HttpResponse.json({})
    }),
  ],
  'people-staff-staff:error': [http.get('/api/staff', () => HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 }))],
}
