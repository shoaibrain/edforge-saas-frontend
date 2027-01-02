/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { usePeopleData } from '../usePeopleData'

let mayView = true
const records = vi.fn((_: { enabled: boolean }) => ({ data: undefined }))
const policy = vi.fn((_: string) => ({ data: undefined }))
const trends = vi.fn(async () => ({}))

vi.mock('@edforge/abac', () => ({ usePermission: (action: string, resource: string) => action === 'view' && resource === 'attendance' && mayView }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu' } }) }))
vi.mock('../../../../hooks/useSections', () => ({ useSectionRoster: () => ({ data: { students: [{ studentId: 's1', studentName: 'Abby Kent' }] }, isLoading: false }) }))
vi.mock('../../../../hooks/useCourses', () => ({ useCourse: () => ({ data: undefined }) }))
vi.mock('../../../../hooks/useStaff', () => ({ useSchoolStaff: () => ({ data: undefined }), flattenStaffData: () => [], getStaffDisplayName: () => '' }))
vi.mock('../../../../hooks/useAttendance', () => ({ useAttendancePolicy: (id: string) => policy(id) }))
vi.mock('../../../../hooks/useSectionAttendance', () => ({ useSectionAttendanceRecords: (a: { enabled: boolean }) => records(a) }))
vi.mock('../../../../hooks/useGrades', () => ({ useGradingPolicies: () => ({ data: undefined }), useSectionGrades: () => ({ data: undefined }) }))
vi.mock('../../../../services/academics.service', () => ({ getAttendanceStudentTrends: () => trends() }))

const section = { sectionId: 'sec-1', schoolId: 'school-1' } as SectionResponseDto
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)
const people = () => renderHook(() => usePeopleData(section, 'school-1'), { wrapper })

describe('usePeopleData and the right to view attendance', () => {
  beforeEach(() => vi.clearAllMocks())

  it('reads attendance for someone who may view it', async () => {
    mayView = true
    const { result } = people()
    expect(result.current.showAttendance).toBe(true)
    expect(records).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true }))
    expect(policy).toHaveBeenLastCalledWith('school-1')
    await waitFor(() => expect(trends).toHaveBeenCalled())
  })

  it('reads none of it for someone who may not', () => {
    mayView = false
    const { result } = people()
    expect(result.current.showAttendance).toBe(false)
    expect(records).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }))
    expect(policy).toHaveBeenLastCalledWith('')
    expect(trends).not.toHaveBeenCalled()
  })
})
