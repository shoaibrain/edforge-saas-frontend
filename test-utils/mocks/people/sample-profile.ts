/**
 * The Staff profile's states on the US sample school (people-staff-staff-profile, design 2.0.2):
 * only the handlers that put the page in a state, served in front of the sample school's own
 * (test-utils/mocks/sample-school.ts). The design's left profile is Claire Greene, who resigned on
 * January 1, 2027: her login closed that day.
 *
 * Test only: never import this from application code.
 */

import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import type { RecordDocumentResponseDto } from '@aibrains/shared-types'
import { SAMPLE, samplePersona, staffDto, staffNamed } from '../../fixtures/sample-school'
import { staffPapers } from '../../fixtures/sample-school/papers'
import { SECTIONS, STAFF_LEAVE, STAFF_LEAVE_HISTORY } from '../../fixtures/sample-school/day'

const CLAIRE = staffNamed('Claire Greene')
export const CLAIRE_LEFT_ON = '2027-01-01'

const staffRead = '/api/staff/:staffId'
const PAIGE = staffNamed('Paige Young')
/** The classes as the server keeps them once Paige Young took Claire's: a new teacher of record from the day she left, and her own assignment in the history. */
const handedOn = SECTIONS.map(({ dto }) =>
  dto.primaryTeacherId !== CLAIRE.id
    ? dto
    : {
        ...dto,
        primaryTeacherId: PAIGE.id,
        primaryTeacherName: 'Paige Young',
        staff: [{ staffId: PAIGE.id, classroomPosition: 'TeacherOfRecord', beginDate: CLAIRE_LEFT_ON }],
        staffHistory: [{ staffId: CLAIRE.id, classroomPosition: 'TeacherOfRecord', beginDate: SAMPLE.year.startDate, endDate: '2026-12-31' }],
      },
)
const handedOnRead = http.get('/api/academics/sections', ({ request }) => {
  const q = new URL(request.url).searchParams
  if (q.get('view')) return undefined
  const teacher = q.get('teacherId')
  return HttpResponse.json({ items: handedOn.filter((s) => !teacher || s.primaryTeacherId === teacher), hasMore: false })
})
const GRACE = staffNamed('Grace Holloway')
/** The pages that are the sample school as it is; the capture only needs the page's own address. */
const AS_IS = ['default', 'office', 'driver', 'teaches', 'leave', 'contact', 'details']

/** The profile's own people keep their drawn year on their own page too, where My leave draws another list. */
const drawnLeave = http.get('/api/staff/:staffId/leave', ({ params }) =>
  HttpResponse.json({ items: [...STAFF_LEAVE, ...STAFF_LEAVE_HISTORY].filter((l) => l.staffId === params.staffId), hasMore: false }),
)

/** The sample school's moment: 10:48 AM, Mountain time. */
const NOW = '2027-02-10T17:48:00.000Z'
const papersRead = '/api/academics/staff/:staffId/documents'
/** Robert Turner's renewed license on its way in, over the papers on file. Only a ready paper has an address to open. */
const withRenewed = (renewed: Pick<RecordDocumentResponseDto, 'status'>, minutesAgo: number) =>
  http.get(papersRead, ({ params }) => {
    const held = staffPapers(String(params.staffId))!.items
    const license = held.find((d) => d.documentType === 'licence')!
    return HttpResponse.json({ items: [{ ...license, downloadUrl: undefined, documentId: license.documentId.replace(/.$/, 'f'), expiresOn: '2032-02-23', uploadedAt: new Date(Date.parse(NOW) - minutesAgo * 60_000).toISOString(), uploadedBy: samplePersona('admin').userId, ...renewed }, ...held] })
  })
/** The file goes through the announce and then the address itself: held, or lost. */
const announced = http.post(papersRead, async ({ params, request }) => {
  const body = (await request.json()) as Record<string, string>
  return HttpResponse.json({ uploadUrl: '/api/upload-held', uploadExpiresIn: 300, document: { ...staffPapers(String(params.staffId))!.items[0], ...body, downloadUrl: undefined, documentId: '00000000-0000-4000-8000-0000000000f0', status: 'pending' } })
})

const held = [
  announced,
  http.put('/api/upload-held', async () => {
    await delay('infinite')
    return new HttpResponse(null)
  }),
]

const PAPERS = 'final-documents-staff-papers'
const papersScenarios: Record<string, HttpHandler[]> = {
  ...Object.fromEntries(['default', 'claire', 'drop', 'add', 'offline'].map((state) => [`${PAPERS}:${state}`, []])),
  [`${PAPERS}:empty`]: [http.get(papersRead, () => HttpResponse.json({ items: [] }))],
  [`${PAPERS}:error`]: [http.get(papersRead, () => HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 }))],
  [`${PAPERS}:off`]: [http.get(papersRead, () => HttpResponse.json({ statusCode: 409, code: 'RECORD_DOCUMENTS_DISABLED' }, { status: 409 }))],
  [`${PAPERS}:loading`]: [
    http.get(papersRead, async () => {
      await delay('infinite')
      return HttpResponse.json({})
    }),
  ],
  [`${PAPERS}:checking`]: [withRenewed({ status: 'scanning' }, 0)],
  [`${PAPERS}:slow`]: [withRenewed({ status: 'scanning' }, 2)],
  [`${PAPERS}:quarantined`]: [withRenewed({ status: 'quarantined' }, 0)],
  [`${PAPERS}:sending`]: held,
  // Sending when the signal goes.
  [`${PAPERS}:failed`]: [announced, http.put('/api/upload-held', () => HttpResponse.error())],
}

const REBECCA = staffNamed('Rebecca Sanders')
/** Rebecca as Give a login draws her: joined on January 26, teaching, no login yet. */
const newTeacher: HttpHandler[] = [
  http.get(staffRead, ({ params }) => (params.staffId === REBECCA.id ? HttpResponse.json({ ...staffDto(REBECCA), gender: 'female', hireDate: '2027-01-26' }) : undefined)),
  http.get('/api/staff/:staffId/assignments', ({ params }) =>
    params.staffId === REBECCA.id
      ? HttpResponse.json({ items: [{ assignmentId: '00000000-0000-4000-8000-0000000000a1', staffId: REBECCA.id, schoolId: SAMPLE.school.id, role: 'teacher', assignmentStatus: 'active', beginDate: '2027-01-26' }] })
      : undefined,
  ),
]
const refusedEmail = http.post('/api/staff/:staffId/account', () => HttpResponse.json({ statusCode: 409, code: 'EMAIL_IN_USE', message: 'Email already in use' }, { status: 409 }))
/** Give a login (people-staff-give-login): the refused state is the account call saying the email is taken. */
const loginScenarios: Record<string, HttpHandler[]> = {
  ...Object.fromEntries(['default', 'sent', 'offline'].map((state) => [`people-staff-give-login:${state}`, newTeacher])),
  'people-staff-give-login:error': [...newTeacher, refusedEmail],
}

export const sampleProfileScenarios: Record<string, HttpHandler[]> = {
  ...papersScenarios,
  ...loginScenarios,
  'people-staff-staff-profile:left': [
    drawnLeave,
    handedOnRead,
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
