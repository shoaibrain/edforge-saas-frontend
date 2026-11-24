/**
 * Service-URL guard for the grades and attendance slice: the grading-policy
 * PATCH with its scheme fields, bulk unfinalize, assessment edit and delete,
 * clearing a section-attendance mark and chronic absence. Pins the exact URL,
 * params and body each call sends.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn().mockResolvedValue({ items: [], total: 0, tooNewCount: 0, chronicThresholdPct: 10, minimumRecordedDays: 10, hasMore: false }),
  apiPost: vi.fn().mockResolvedValue({ unfinalized: 0, notFinal: 0, errors: [] }),
  apiPut: vi.fn(),
  apiPatch: vi.fn().mockResolvedValue({}),
  apiDelete: vi.fn().mockResolvedValue(undefined),
}))

import { apiDelete, apiGet, apiPatch, apiPost } from '../../lib/api'
import {
  bulkUnfinalizeGrades,
  clearSectionAttendance,
  deleteAssessment,
  getChronicAbsence,
  updateAssessment,
  updateGradingPolicy,
} from '../academics.service'

const get = apiGet as unknown as ReturnType<typeof vi.fn>
const post = apiPost as unknown as ReturnType<typeof vi.fn>
const patch = apiPatch as unknown as ReturnType<typeof vi.fn>
const del = apiDelete as unknown as ReturnType<typeof vi.fn>

const SCHOOL = 'sch-1'
const REF = { schoolId: SCHOOL, sectionId: 'sec-1', courseId: 'c-1', termId: 't-1' }

describe('grades URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('updateGradingPolicy → PATCH /academics/grading-policies/:id?schoolId= with gpaScale, schemeType and divisions', async () => {
    const body = { gpaScale: '5.0' as const, schemeType: 'division' as const, divisions: [{ label: 'First', minPercentage: 60 }] }
    await updateGradingPolicy('p1', SCHOOL, body)
    expect(patch).toHaveBeenCalledWith(`/academics/grading-policies/p1?schoolId=${SCHOOL}`, body)
  })

  it('bulkUnfinalizeGrades → POST /academics/grades/unfinalize/bulk with the classroom term and reason', async () => {
    await bulkUnfinalizeGrades({ sectionId: 'sec-1', termId: 't-1', schoolId: SCHOOL, reason: 'A mark was wrong' })
    expect(post).toHaveBeenCalledWith('/academics/grades/unfinalize/bulk', { sectionId: 'sec-1', termId: 't-1', schoolId: SCHOOL, reason: 'A mark was wrong' })
  })

  it('updateAssessment → PATCH /academics/grades/assessments/:id with the ref and the changed fields', async () => {
    await updateAssessment('q 1', { ...REF, assignmentName: 'Unit test' })
    expect(patch).toHaveBeenCalledWith('/academics/grades/assessments/q%201', { ...REF, assignmentName: 'Unit test' })
  })

  it('deleteAssessment → DELETE /academics/grades/assessments/:id?schoolId&sectionId&courseId&termId', async () => {
    await deleteAssessment('q1', REF)
    expect(del).toHaveBeenCalledWith(`/academics/grades/assessments/q1?schoolId=${SCHOOL}&sectionId=sec-1&courseId=c-1&termId=t-1`)
  })
})

describe('attendance URLs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('clearSectionAttendance → DELETE /academics/section-attendance/:date/:sectionId/:studentId?schoolId=', async () => {
    await clearSectionAttendance('2026-11-18', 'sec-1', 'stu-1', SCHOOL)
    expect(del).toHaveBeenCalledWith(`/academics/section-attendance/2026-11-18/sec-1/stu-1?schoolId=${SCHOOL}`)
  })

  it('getChronicAbsence → GET /academics/attendance/chronic with school, year, dates and page size', async () => {
    const params = { schoolId: SCHOOL, academicYearId: 'y83', startDate: '2026-04-14', endDate: '2026-11-18', limit: 12 }
    await getChronicAbsence(params)
    expect(get).toHaveBeenCalledWith('/academics/attendance/chronic', params, { signal: undefined })
    await getChronicAbsence({ ...params, cursor: 'next' })
    expect(get).toHaveBeenLastCalledWith('/academics/attendance/chronic', { ...params, cursor: 'next' }, { signal: undefined })
  })
})
