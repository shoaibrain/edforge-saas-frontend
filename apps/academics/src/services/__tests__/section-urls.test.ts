/**
 * Service-URL guard for the classroom rules, roster changes, grade report and
 * class list PDF: each asserts the exact URL, params and body the backend
 * serves (sections.controller, section-rules.schema).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  apiGet: vi.fn().mockResolvedValue({}),
  apiPost: vi.fn().mockResolvedValue({}),
  apiPatch: vi.fn().mockResolvedValue({}),
}))
vi.mock('../../lib/api', () => ({
  api: { get: apiMock.get },
  apiGet: apiMock.apiGet,
  apiPost: apiMock.apiPost,
  apiPatch: apiMock.apiPatch,
}))

import { readApiError } from '@edforge/api-client/errors'
import {
  checkSection,
  closeSection,
  createSection,
  enrollStudentsInSection,
  getSectionAvailability,
  getSectionEligibleStudents,
  getSectionGradeMismatches,
  getSectionIdentifierAvailability,
  getSectionImpact,
  getSectionRoster,
  getSectionRosterPdf,
  moveSectionStudent,
  reopenSection,
  updateSection,
} from '../academics.service'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const SECTION = '22222222-2222-2222-2222-222222222222'
const STUDENT = '33333333-3333-3333-3333-333333333333'

describe('classroom URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('closeSection → POST /academics/sections/:id/close?schoolId= with the moves, reason and last day as sent', async () => {
    const body = {
      endDate: '2026-11-20',
      reason: 'merged' as const,
      moves: [{ studentIds: [STUDENT], toSectionId: 'other-section' }],
      endRemaining: true,
    }
    await closeSection(SECTION, SCHOOL, body)
    expect(apiMock.apiPost).toHaveBeenCalledWith(`/academics/sections/${SECTION}/close?schoolId=${SCHOOL}`, body)
  })

  it('reopenSection → POST /academics/sections/:id/reopen?schoolId= with an empty body', async () => {
    await reopenSection(SECTION, SCHOOL)
    expect(apiMock.apiPost).toHaveBeenCalledWith(`/academics/sections/${SECTION}/reopen?schoolId=${SCHOOL}`, {})
  })

  it('checkSection → POST /academics/sections/check?schoolId= for an edit, the body as sent', async () => {
    const body = { mode: 'update' as const, schoolId: SCHOOL, sectionId: SECTION, section: { maxEnrollment: 30, effectiveDate: '2026-11-20' } }
    await checkSection(body)
    expect(apiMock.apiPost).toHaveBeenCalledWith(`/academics/sections/check?schoolId=${SCHOOL}`, body)
  })

  it('checkSection names the school of a new classroom, which its body only carries inside the draft', async () => {
    const body = { mode: 'create' as const, section: { schoolId: SCHOOL, courseId: 'c' } }
    await checkSection(body)
    expect(apiMock.apiPost).toHaveBeenCalledWith(`/academics/sections/check?schoolId=${SCHOOL}`, body)
  })

  it('getSectionIdentifierAvailability → GET /academics/sections/identifier-availability with every query field', async () => {
    const query = { schoolId: SCHOOL, courseId: 'c', academicYearId: 'y', identifier: '7B', excludeSectionId: SECTION }
    await getSectionIdentifierAvailability(query)
    expect(apiMock.apiGet).toHaveBeenCalledWith('/academics/sections/identifier-availability', query)
  })

  it('getSectionAvailability → GET /academics/sections/availability with staff ids comma-separated', async () => {
    await getSectionAvailability({ schoolId: SCHOOL, academicYearId: 'y', staffIds: ['t1', 't2'], locationId: 'r1', excludeSectionId: SECTION })
    expect(apiMock.apiGet).toHaveBeenCalledWith('/academics/sections/availability', {
      schoolId: SCHOOL,
      academicYearId: 'y',
      staffIds: 't1,t2',
      locationId: 'r1',
      excludeSectionId: SECTION,
    })
  })

  it('getSectionImpact → GET /academics/sections/:id/impact?schoolId', async () => {
    await getSectionImpact(SECTION, SCHOOL)
    expect(apiMock.apiGet).toHaveBeenCalledWith(`/academics/sections/${SECTION}/impact`, { schoolId: SCHOOL })
  })

  it('getSectionRoster → GET /academics/sections/:id/students?schoolId, with the day when one is given', async () => {
    await getSectionRoster(SECTION, SCHOOL)
    expect(apiMock.apiGet).toHaveBeenLastCalledWith(`/academics/sections/${SECTION}/students`, { schoolId: SCHOOL })
    await getSectionRoster(SECTION, SCHOOL, '2026-11-17')
    expect(apiMock.apiGet).toHaveBeenLastCalledWith(`/academics/sections/${SECTION}/students`, { schoolId: SCHOOL, date: '2026-11-17' })
  })

  it('getSectionEligibleStudents → GET /academics/sections/:id/eligible-students?schoolId', async () => {
    await getSectionEligibleStudents(SECTION, SCHOOL)
    expect(apiMock.apiGet).toHaveBeenCalledWith(`/academics/sections/${SECTION}/eligible-students`, { schoolId: SCHOOL })
  })

  it('enrollStudentsInSection → POST /academics/sections/:id/students/batch?schoolId with studentIds', async () => {
    await enrollStudentsInSection(SECTION, SCHOOL, [STUDENT])
    expect(apiMock.apiPost).toHaveBeenCalledWith(`/academics/sections/${SECTION}/students/batch?schoolId=${SCHOOL}`, { studentIds: [STUDENT] })
  })

  it('moveSectionStudent → POST /academics/sections/:from/students/:studentId/move?schoolId with the target', async () => {
    await moveSectionStudent(SECTION, STUDENT, SCHOOL, { toSectionId: 'to' })
    expect(apiMock.apiPost).toHaveBeenCalledWith(`/academics/sections/${SECTION}/students/${STUDENT}/move?schoolId=${SCHOOL}`, { toSectionId: 'to' })
  })

  it('getSectionGradeMismatches → GET /academics/sections/grade-mismatches?schoolId&academicYearId', async () => {
    await getSectionGradeMismatches(SCHOOL, 'y')
    expect(apiMock.apiGet).toHaveBeenCalledWith('/academics/sections/grade-mismatches', { schoolId: SCHOOL, academicYearId: 'y' })
  })

  it('createSection and updateSection carry meetings, staff, environment and language', async () => {
    const fields = {
      meetings: [{ dayOfWeek: 0, classPeriodId: 'p1' }],
      staff: [{ staffId: 't1', classroomPosition: 'TeacherOfRecord' as const }],
      educationalEnvironment: 'Laboratory' as const,
      instructionLanguage: 'nep',
    }
    await createSection({ courseId: 'c', schoolId: SCHOOL, academicYearId: 'y', sectionNumber: '7B', primaryTeacherId: 't1', maxEnrollment: 30, ...fields })
    expect(apiMock.apiPost).toHaveBeenCalledWith('/academics/sections', expect.objectContaining(fields))
    await updateSection(SECTION, SCHOOL, { ...fields, effectiveDate: '2026-11-20' })
    expect(apiMock.apiPatch).toHaveBeenCalledWith(`/academics/sections/${SECTION}?schoolId=${SCHOOL}`, { ...fields, effectiveDate: '2026-11-20' })
  })
})

describe('class list PDF', () => {
  beforeEach(() => vi.clearAllMocks())

  it('GET /academics/sections/:id/roster.pdf as a blob, with Accept: application/pdf and comma-separated lists', async () => {
    const pdf = new Blob(['%PDF'], { type: 'application/pdf' })
    apiMock.get.mockResolvedValueOnce({ data: pdf })
    const out = await getSectionRosterPdf(SECTION, SCHOOL, {
      include: ['studentId', 'grade'],
      order: 'grade',
      students: ['a', 'b'],
      printedOn: '2026-11-24',
    })
    expect(out).toBe(pdf)
    expect(apiMock.get).toHaveBeenCalledWith(`/academics/sections/${SECTION}/roster.pdf`, {
      params: { schoolId: SCHOOL, include: 'studentId,grade', order: 'grade', students: 'a,b', printedOn: '2026-11-24' },
      responseType: 'blob',
      headers: { Accept: 'application/pdf' },
    })
  })

  it('leaves out empty lists', async () => {
    apiMock.get.mockResolvedValueOnce({ data: new Blob([]) })
    await getSectionRosterPdf(SECTION, SCHOOL, { include: [], order: 'name' })
    expect(apiMock.get.mock.calls[0][1].params).toEqual({ schoolId: SCHOOL, include: undefined, order: 'name', students: undefined, printedOn: undefined })
  })

  it('reads the error envelope a refused blob request carries', async () => {
    const body = new Blob([JSON.stringify({ statusCode: 403, code: 'SECTION_OUT_OF_SCOPE', message: 'You do not have access to this classroom' })], {
      type: 'application/json',
    })
    apiMock.get.mockRejectedValueOnce({ message: 'Request failed', response: { status: 403, data: body } })
    const err = await getSectionRosterPdf(SECTION, SCHOOL, {}).catch((e: unknown) => e)
    expect(readApiError(err)).toMatchObject({ status: 403, code: 'SECTION_OUT_OF_SCOPE' })
  })
})
