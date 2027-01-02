/**
 * The School papers states on the US sample school (documents/school-papers):
 * only the handlers that put the page in a state, served in front of the sample
 * school's own (test-utils/mocks/sample-school.ts).
 *
 * Test only: never import this from application code.
 */
import { delay, http, HttpResponse, type HttpHandler } from 'msw'
import type { RecordDocumentResponseDto } from '@aibrains/shared-types'
import { SAMPLE, samplePersona } from '../../fixtures/sample-school'
import { schoolPapers } from '../../fixtures/sample-school/school-papers'

const read = '/api/academics/school-documents'
const expiring = '/api/academics/school-documents/expiring'
const credentials = '/api/credentials/expiring'
/** The sample school's moment: 10:48 AM, Mountain time. */
const NOW = '2027-02-10T17:48:00.000Z'

const registration = () => schoolPapers().find((d) => d.documentType === 'school_registration')!
const renewed = (status: RecordDocumentResponseDto['status']): RecordDocumentResponseDto => ({
  ...registration(), documentId: registration().documentId.replace(/.$/, 'e'), expiresOn: '2028-03-11', status, downloadUrl: undefined,
})
/** The renewed registration with the safety check, sent `minutesAgo` by someone else's screen. */
const checkingSince = (minutesAgo: number) =>
  http.get(read, () => HttpResponse.json({ items: [{ ...renewed('scanning'), uploadedAt: new Date(Date.parse(NOW) - minutesAgo * 60_000).toISOString(), uploadedBy: samplePersona('admin').userId }, ...schoolPapers()] }))

/** The file goes through the announce and then the address itself: held, or lost. */
const announced = http.post(read, async ({ request }) => {
  const body = (await request.json()) as Record<string, string>
  return HttpResponse.json({ uploadUrl: '/api/upload-held', uploadExpiresIn: 300, document: { ...renewed('pending'), ...body } })
})
const held = [
  announced,
  http.put('/api/upload-held', async () => {
    await delay('infinite')
    return new HttpResponse(null)
  }),
]

/** Renewed early: nothing runs out within the warning. */
const LATER: Record<string, string> = { school_registration: '2028-03-11', agreement: '2028-06-30' }
const answers = (status: number, body: Record<string, unknown>) => http.get(read, () => HttpResponse.json({ statusCode: status, ...body }, { status }))
const noDated = [
  http.get(expiring, () => HttpResponse.json({ schoolId: SAMPLE.school.id, through: SAMPLE.now.date, items: [] })),
  http.get(credentials, () => HttpResponse.json([])),
]

const PAGE = 'final-documents-school-papers'
export const sampleSchoolPaperScenarios: Record<string, HttpHandler[]> = {
  ...Object.fromEntries(['default', 'drop', 'renew', 'offline', 'waiting'].map((state) => [`${PAGE}:${state}`, [] as HttpHandler[]])),
  [`${PAGE}:waiting`]: [announced],
  [`${PAGE}:sending`]: held,
  [`${PAGE}:failed`]: [announced, http.put('/api/upload-held', () => HttpResponse.error())],
  [`${PAGE}:checking`]: [checkingSince(0)],
  [`${PAGE}:slow`]: [checkingSince(2)],
  [`${PAGE}:nothing-due`]: [http.get(read, () => HttpResponse.json({ items: schoolPapers().map((d) => ({ ...d, ...(LATER[d.documentType] && { expiresOn: LATER[d.documentType] }) })) })), ...noDated],
  [`${PAGE}:empty`]: [http.get(read, () => HttpResponse.json({ items: [] })), ...noDated],
  [`${PAGE}:error`]: [answers(500, { message: 'Internal server error' })],
  [`${PAGE}:off`]: [answers(404, { code: 'RECORD_DOCUMENTS_DISABLED' })],
  [`${PAGE}:loading`]: [
    http.get(read, async () => {
      await delay('infinite')
      return HttpResponse.json({})
    }),
  ],
}
