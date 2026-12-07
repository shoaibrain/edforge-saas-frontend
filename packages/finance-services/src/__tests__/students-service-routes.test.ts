import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Route-shape guard for the students service.
 *
 * Both calls here are CROSS-DOMAIN reads against the academics microservice
 * (finance MFE consumes them for student lookup + family-billing). They pin
 * the exact path so a refactor can't silently rewrite the URL — a wrong path
 * produces 403 SigV4 (API GW falls through to IAM auth when no route matches).
 *
 * If you change a URL here, change the backend route + API GW spec in the
 * same PR (the three-way route handoff), or this test should fail.
 */

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(() => Promise.resolve({})),
}))

import { apiGet } from '@edforge/api-client'
import { searchStudents, listAllStudents, getStudent, getStudentFamily, getGradeCounts } from '../services/students.service'

const mockApiGet = vi.mocked(apiGet)

const SCHOOL = 'sch-1'
const STUDENT = 'stu-1'

describe('students.service route shapes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('searchStudents passes the abort signal so a newer search cancels it (S13-14)', async () => {
    mockApiGet.mockResolvedValue({ items: [], hasMore: false })
    const signal = new AbortController().signal
    await searchStudents(SCHOOL, 'ann', 20, signal)
    expect(mockApiGet).toHaveBeenCalledWith('/academics/students', expect.objectContaining({ search: 'ann' }), { signal })
  })

  it('searchStudents → GET /academics/students', async () => {
    mockApiGet.mockResolvedValue({ items: [], hasMore: false })
    await searchStudents(SCHOOL, 'ann')
    expect(mockApiGet).toHaveBeenCalledWith('/academics/students', {
      schoolId: SCHOOL,
      search: 'ann',
      status: 'active',
      limit: 20,
    })
  })

  it('listAllStudents → GET /academics/students, following the cursor', async () => {
    mockApiGet
      .mockResolvedValueOnce({ items: [{ studentId: 's1' }], hasMore: true, lastEvaluatedKey: 'k1' })
      .mockResolvedValueOnce({ items: [{ studentId: 's2' }], hasMore: false })

    const students = await listAllStudents(SCHOOL, { status: 'active' })

    expect(students.map((s) => s.studentId)).toEqual(['s1', 's2'])
    expect(mockApiGet).toHaveBeenNthCalledWith(1, '/academics/students', {
      schoolId: SCHOOL,
      status: 'active',
      limit: 250,
    })
    expect(mockApiGet).toHaveBeenNthCalledWith(2, '/academics/students', {
      schoolId: SCHOOL,
      status: 'active',
      limit: 250,
      cursor: 'k1',
    })
  })

  it('listAllStudents accepts a legacy bare-array response', async () => {
    mockApiGet.mockResolvedValueOnce([{ studentId: 's1' }])

    const students = await listAllStudents(SCHOOL, { status: 'active' })

    expect(students.map((s) => s.studentId)).toEqual(['s1'])
    expect(mockApiGet).toHaveBeenCalledTimes(1)
  })

  it('getStudent → GET /academics/students/:studentId?schoolId=, without the 403 toast', async () => {
    mockApiGet.mockResolvedValue({ studentId: STUDENT })
    await getStudent(STUDENT, SCHOOL)
    expect(mockApiGet).toHaveBeenCalledWith(`/academics/students/${STUDENT}`, { schoolId: SCHOOL }, { meta: { gracefulDegradation: true } })
  })

  it('getStudentFamily → GET /academics/students/:studentId/family?schoolId=', async () => {
    mockApiGet.mockResolvedValue({ family: null, siblings: [] })
    await getStudentFamily(STUDENT, SCHOOL)
    expect(mockApiGet).toHaveBeenCalledWith(
      `/academics/students/${STUDENT}/family`,
      { schoolId: SCHOOL },
    )
  })

  it('getGradeCounts → GET /academics/students/grade-counts, active students only', async () => {
    mockApiGet.mockResolvedValueOnce({ counts: [{ gradeLevel: '1', count: 13 }] })
    await expect(getGradeCounts(SCHOOL)).resolves.toEqual([{ gradeLevel: '1', count: 13 }])
    expect(mockApiGet).toHaveBeenCalledWith(
      '/academics/students/grade-counts',
      { schoolId: SCHOOL, status: 'active' },
      { meta: { gracefulDegradation: true } },
    )
  })

  it('getGradeCounts is null on a backend without the route, so Batch counts the roster', async () => {
    mockApiGet.mockRejectedValueOnce(Object.assign(new Error('404'), { response: { status: 404, data: {} } }))
    await expect(getGradeCounts(SCHOOL)).resolves.toBeNull()
    mockApiGet.mockResolvedValueOnce({ items: [], hasMore: false })
    await expect(getGradeCounts(SCHOOL)).resolves.toBeNull()
  })
})
