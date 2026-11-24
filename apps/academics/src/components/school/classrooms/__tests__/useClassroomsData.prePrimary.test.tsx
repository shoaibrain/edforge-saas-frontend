/// <reference types="@testing-library/jest-dom" />
/**
 * Pre-primary judging on the school tabs follows the server: while
 * acadPrePrimaryUnjudged is off a pre-primary classroom is judged like any
 * other; on, it has no pass or fail.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useClassroomsData } from '../useClassroomsData'

let unjudgedOn = false
vi.mock('@edforge/abac', () => ({ useAcadFlag: (flag: string) => flag === 'acadPrePrimaryUnjudged' && unjudgedOn }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }) }))

const grade = (studentId: string, pct: number) => ({
  studentId,
  numericGrade: pct,
  letterGrade: pct < 35 ? 'E' : 'A',
  isFinal: false,
  updatedAt: '2026-11-01',
  assignments: [{ assignmentId: 'q1', assignmentName: 'Quiz 1', possiblePoints: 100, earnedPoints: pct }],
})
const section = (sectionId: string, courseId: string) => ({ sectionId, courseId, sectionName: sectionId, sectionNumber: '1', primaryTeacherId: 'ra', isActive: true, currentEnrollment: 2, maxEnrollment: 30 })
const pages = <T,>(items: T[]) => ({ data: { pages: [{ items }] }, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn(), isLoading: false })

vi.mock('../../../../hooks/useSchool', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y1', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
  useGradingPeriods: () => ({ data: [{ termId: 't1', name: 'First term', startDate: '2026-04-14', endDate: '2027-01-14', sequence: 1, isCurrent: true }], isFetched: true }),
}))
vi.mock('../../../../hooks/useSections', () => ({
  useSections: () => pages([section('ukg', 'c-ukg'), section('g5', 'c-5')]),
  flattenSectionPages: (d: { pages: { items: unknown[] }[] }) => d.pages.flatMap((p) => p.items),
  useBulkSectionRosters: (ids: string[]) => ids.map(() => ({ data: { students: [{ studentId: 's1', studentName: 'Asha' }, { studentId: 's2', studentName: 'Bina' }] } })),
}))
vi.mock('../../../../hooks/useCourses', () => ({
  useCourses: () => pages([{ courseId: 'c-ukg', courseName: 'World Around Us', gradeLevels: ['UKG'] }, { courseId: 'c-5', courseName: 'Science', gradeLevels: ['5'] }]),
  flattenCoursePages: (d: { pages: { items: unknown[] }[] }) => d.pages.flatMap((p) => p.items),
}))
vi.mock('../../../../hooks/useStaff', () => ({ useSchoolStaff: () => ({ data: undefined }), flattenStaffData: () => [], getStaffDisplayName: () => '' }))
vi.mock('../../../../hooks/useSectionAttendance', () => ({ sectionAttendanceKeys: { records: (...a: string[]) => ['section-attendance', ...a] } }))
vi.mock('../../../../hooks/useGrades', () => ({
  useGradingPolicies: () => ({ data: [{ policyName: 'Standard', isDefault: true, minimumPassingGrade: 35, letterGrades: [] }] }),
  useBulkSectionGrades: (ids: string[]) => ids.map(() => ({ data: { grades: [grade('s1', 95), grade('s2', 20)] } })),
}))
vi.mock('../../../../services/academics.service', () => ({ getCalendarDays: async () => [], getSectionAttendanceByDate: async () => ({ items: [] }) }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

const rowsOf = () => {
  const { result } = renderHook(() => useClassroomsData('school-1', undefined), { wrapper })
  return { data: result.current, ukg: result.current.rows.find((r) => r.id === 'ukg')!, g5: result.current.rows.find((r) => r.id === 'g5')! }
}

beforeEach(() => {
  unjudgedOn = false
})

describe('useClassroomsData pre-primary', () => {
  it('judges a pre-primary classroom like any other while the flag is off', () => {
    const { data, ukg } = rowsOf()
    expect(data.prePrimaryUnjudged).toBe(false)
    expect(ukg.prePrimary).toBe(false)
    expect(ukg.marks?.belowPass).toBe(1)
  })

  it('leaves a pre-primary classroom unjudged once the flag is on, and judges the rest', () => {
    unjudgedOn = true
    const { data, ukg, g5 } = rowsOf()
    expect(data.prePrimaryUnjudged).toBe(true)
    expect(ukg.prePrimary).toBe(true)
    expect(ukg.marks?.belowPass).toBeNull()
    expect(g5.prePrimary).toBe(false)
    expect(g5.marks?.belowPass).toBe(1)
  })
})
