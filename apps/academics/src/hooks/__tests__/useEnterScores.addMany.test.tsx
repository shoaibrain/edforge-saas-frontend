/**
 * Bring scores in writes through `addMany`: it reads the scores once more first and writes nothing when one of the
 * rows changed since the check.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => ({}), useParams: () => ({}) }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('../../lib/api', () => ({ api: {}, apiGet: api.apiGet, apiPost: api.apiPost, apiPatch: api.apiPatch, apiPut: vi.fn(), apiDelete: api.apiDelete }))

const sheets = vi.hoisted(() => ({ items: [] as Record<string, unknown>[], move: vi.fn() }))
vi.mock('@edforge/api-client/hooks', () => ({
  useExamScoreSheets: () => ({ state: sheets.items.length ? 'ready' : 'off', data: sheets.items.length ? { items: sheets.items } : undefined, refetch: vi.fn() }),
  useMoveScoreSheet: () => ({ mutateAsync: sheets.move }),
}))

import { useEnterScores } from '../useEnterScores'

const user = (role: string, globalRole = 'TenantUser') => ({ id: 'user-1', globalRole, tenantId: 't-1', assignments: { 'school-1': role } }) as unknown as UserIdentity

const SECTION = { sectionId: 's10a', courseId: 'sci', courseName: 'Science', sectionNumber: 'A', gradeLevel: '10', primaryTeacherId: 'staff-claire', schoolId: 'school-1' }
const EXAM = { examId: 'e1', examName: 'Unit test 2', status: 'in_progress', gradeLevels: ['10'], academicYearId: 'y1', schoolId: 'school-1' }
const PAPER = {
  examCourseId: 'ec1',
  examId: 'e1',
  courseId: 'sci',
  courseName: 'Science',
  maxMarks: 100,
  passingMarks: 60,
  components: [
    { code: 'theory', label: 'Theory', fullMarks: 75, passMarks: 45 },
    { code: 'practical', label: 'Practical', fullMarks: 25, passMarks: 15 },
  ],
}
const STUDENTS = [
  ['st1', 'Dylan Brooks', '2022-0708'],
  ['st2', 'Blake Bennett', '2023-1004'],
  ['st3', 'Theo Richardson', '2023-2040'],
].map(([studentId, studentName, studentNumber], i) => ({ studentId, studentName, studentNumber, rollNumber: String(1001 + i), sectionId: 's10a', enrolledAt: '2026-08-24' }))
const ENROLMENTS = STUDENTS.map((s, i) => ({ enrollmentId: `en${i + 1}`, studentId: s.studentId, status: 'enrolled', gradeLevel: '10' }))
const SAVED = [{ examScoreId: 'sc1', examCourseId: 'ec1', enrollmentId: 'en1', rawScore: 86, componentScores: { theory: 64, practical: 22 }, status: 'entered', version: 1, updatedAt: '2027-02-10T15:42:00Z' }]
const POLICY = {
  policyId: 'pol',
  isDefault: true,
  isActive: true,
  minimumPassingGrade: 60,
  letterGrades: [
    { letter: 'A', minPercentage: 90, maxPercentage: 100, gpaPoints: 4 },
    { letter: 'B', minPercentage: 80, maxPercentage: 89.99, gpaPoints: 3 },
    { letter: 'C', minPercentage: 70, maxPercentage: 79.99, gpaPoints: 2 },
    { letter: 'D', minPercentage: 60, maxPercentage: 69.99, gpaPoints: 1 },
    { letter: 'F', minPercentage: 0, maxPercentage: 59.99, gpaPoints: 0, isPassing: false },
  ],
}

function routes(staffId = 'staff-claire') {
  return async (url: string) => {
    if (url === '/schools/school-1/academic-years/current') return { yearId: 'y1', name: '2026-27', startDate: '2026-08-24', endDate: '2027-06-04' }
    if (url === '/academics/sections/s10a') return SECTION
    if (url === '/academics/sections/s10a/students') return { sectionId: 's10a', students: STUDENTS }
    if (url === '/academics/exams') return { items: [EXAM], hasMore: false }
    if (url === '/academics/exams/e1/courses') return { items: [PAPER] }
    if (url === '/academics/schools/school-1/years/y1/enrollments') return { items: ENROLMENTS, hasMore: false }
    if (url === '/academics/exams/e1/scores') return { items: SAVED, hasMore: false }
    if (url === '/academics/grading-policies') return { items: [POLICY] }
    if (url === '/users/user-1') return { staffId }
    return { items: [] }
  }
}

const TEACHER = ['exams:view', 'exam-scores:enter', 'enrollment:view']

async function open() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: user('Teacher'), activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': TEACHER } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  const hook = renderHook(() => useEnterScores('s10a', undefined, 'Score'), { wrapper })
  await waitFor(() => expect(hook.result.current.canEdit && hook.result.current.edits.en1).toBeTruthy())
  return hook
}

describe('adding a sheet of scores', () => {
  beforeEach(() => {
    localStorage.clear()
    api.apiGet.mockReset().mockImplementation(routes())
    api.apiPost.mockReset().mockResolvedValue({ totalFailed: 0 })
    api.apiPatch.mockReset().mockResolvedValue({})
  })

  it('writes the rows when nothing changed since they were read', async () => {
    const hook = await open()
    let done = ''
    await act(async () => void (done = await hook.result.current.addMany({ en2: { components: { theory: '60', practical: '20' } } })))
    expect(done).toBe('added')
    expect(api.apiPost).toHaveBeenCalledTimes(1)
  })

  it('writes nothing when a score on one of the rows changed meanwhile', async () => {
    const hook = await open()
    const before = routes()
    api.apiGet.mockImplementation(async (url: string) =>
      url === '/academics/exams/e1/scores' ? { items: [{ ...SAVED[0], rawScore: 90, componentScores: { theory: 68, practical: 22 }, version: 2 }], hasMore: false } : before(url),
    )
    let done = ''
    await act(async () => void (done = await hook.result.current.addMany({ en1: { components: { theory: '60', practical: '20' } } })))
    expect(done).toBe('changed')
    expect(api.apiPost).not.toHaveBeenCalled()
    expect(api.apiPatch).not.toHaveBeenCalled()
  })
})
