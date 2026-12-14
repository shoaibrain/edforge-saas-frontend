/** Service-URL guard for the edforge#1770 reads: exact URL and params the backend serves. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn().mockResolvedValue({}),
  apiPost: vi.fn().mockResolvedValue({}),
}))

import { apiGet, apiPost } from '../../lib/api'
import { createSectionsByGrade, getEnrollmentSummary, getExamSummary, getExams, getStudents, publishExamResultCards } from '../academics.service'

const get = apiGet as unknown as ReturnType<typeof vi.fn>
const post = apiPost as unknown as ReturnType<typeof vi.fn>

beforeEach(() => vi.clearAllMocks())

describe('edforge#1770 service URLs', () => {
  it('exam progress and summary', async () => {
    await getExams({ schoolId: 's', progress: true })
    expect(get).toHaveBeenLastCalledWith('/academics/exams', { schoolId: 's', progress: true })
    await getExams({ schoolId: 's' })
    expect(get).toHaveBeenLastCalledWith('/academics/exams', { schoolId: 's' })
    await getExamSummary('e', 's')
    expect(get).toHaveBeenLastCalledWith('/academics/exams/e', { schoolId: 's', view: 'summary' })
  })

  it('bulk publish of result cards', async () => {
    await publishExamResultCards('s', 'e', 'ok')
    expect(post).toHaveBeenLastCalledWith('/academics/result-cards?action=publish', { schoolId: 's', examId: 'e', notes: 'ok' })
  })

  it('students: comma-separated statuses and sections, absent and back today', async () => {
    await getStudents({ schoolId: 's', statuses: ['inactive', 'withdrawn'], sectionIds: ['a', 'b'], absentToday: true, backToday: true })
    expect(get).toHaveBeenLastCalledWith('/academics/students', expect.objectContaining({ status: 'inactive,withdrawn', sectionId: 'a,b', absentToday: true, backToday: true }))
    await getStudents({ schoolId: 's', status: 'active' })
    expect(get.mock.calls.at(-1)![1]).toEqual({ schoolId: 's', status: 'active' })
  })

  it('enrollment summary since, and bulk sections by grade', async () => {
    await getEnrollmentSummary('s', 'y', '2026-04-14')
    expect(get).toHaveBeenLastCalledWith('/academics/schools/s/years/y/enrollments/summary', { since: '2026-04-14' })
    await createSectionsByGrade({ schoolId: 's', academicYearId: 'y', gradeLevel: '5', count: 3 })
    expect(post).toHaveBeenLastCalledWith('/academics/sections?mode=bulk-by-grade', { schoolId: 's', academicYearId: 'y', gradeLevel: '5', count: 3 })
  })
})
