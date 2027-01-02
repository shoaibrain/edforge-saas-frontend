/// <reference types="@testing-library/jest-dom" />
/**
 * A pre-primary classroom is never judged on its pages: no pass mark and no
 * letters, whatever acadPrePrimaryUnjudged says (that flag only changes what
 * the server stores).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { usePeopleData } from '../usePeopleData'

let courseGrades = ['UKG']
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu' } }) }))
vi.mock('../../../../hooks/useSections', () => ({
  useSectionRoster: () => ({ data: { students: [{ studentId: 's1', studentName: 'Asha', enrolledAt: '2026-05-01' }] }, isLoading: false }),
}))
vi.mock('../../../../hooks/useCourses', () => ({ useCourse: () => ({ data: { gradeLevels: courseGrades } }) }))
vi.mock('../../../../hooks/useStaff', () => ({ useSchoolStaff: () => ({ data: undefined }), flattenStaffData: () => [], getStaffDisplayName: () => '' }))
vi.mock('../../../../hooks/useAttendance', () => ({ useAttendancePolicy: () => ({ data: undefined }) }))
vi.mock('../../../../hooks/useSectionAttendance', () => ({ useSectionAttendanceRecords: () => ({ data: [] }) }))
vi.mock('../../../../hooks/useGrades', () => ({
  useGradingPolicies: () => ({ data: [{ isDefault: true, minimumPassingGrade: 35 }] }),
  useSectionGrades: () => ({ data: { grades: [{ studentId: 's1', numericGrade: 20, letterGrade: 'E', isFinal: false, updatedAt: '2026-11-01', assignments: [] }] } }),
}))
vi.mock('../../../../services/academics.service', () => ({ getAttendanceStudentTrends: async () => ({}) }))

const section = { sectionId: 'sec-1', schoolId: 'school-1', courseId: 'c-ukg', primaryTeacherId: 'ra' } as SectionResponseDto

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

const people = () => renderHook(() => usePeopleData(section, 'school-1'), { wrapper }).result.current

beforeEach(() => {
  courseGrades = ['UKG']
})

describe('usePeopleData pre-primary', () => {
  it('shows a pre-primary classroom without a pass mark or letters, even with a stored letter', () => {
    const p = people()
    expect(p.unjudged).toBe(true)
    expect(p.thresholds.passMark).toBeNull()
    expect(p.rows[0]).toMatchObject({ mark: { percent: 20, letter: '' }, belowPass: false })
  })

  it('judges a classroom above pre-primary', () => {
    courseGrades = ['5']
    const p = people()
    expect(p.unjudged).toBe(false)
    expect(p.thresholds.passMark).toBe(35)
    expect(p.rows[0]).toMatchObject({ mark: { percent: 20, letter: 'E' }, belowPass: true })
  })
})
