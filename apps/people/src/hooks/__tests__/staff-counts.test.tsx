/**
 * #619: directory counts come from `GET /staff/summary`, and the staffing
 * ratio's students from `GET /academics/dashboard/overview` (Home's figure),
 * with no staff list read.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { staffSummarySchema, type StaffSummaryDto } from '@aibrains/shared-types'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { getStaffSummary } from '../../services/staff.service'
import { useStaffSummary } from '../useStaff'
import { useSchoolEnrolledTotal } from '../useSchoolEnrollment'

const SCHOOL = '7f1c2a90-3b4d-4e5f-8a6b-1c2d3e4f5a6b'

const summary: StaffSummaryDto = staffSummarySchema.parse({
  schoolId: SCHOOL,
  total: 22,
  byEmploymentStatus: { active: 17, on_leave: 1, suspended: 0, terminated: 3, retired: 1, resigned: 0 },
  byEmploymentType: { full_time: 15, part_time: 4, contract: 3, temporary: 0, volunteer: 0 },
  byAccessStatus: { none: 3, invited: 2, active: 14, disabled: 3 },
})

const person = (over: Partial<UserIdentity>): UserIdentity =>
  ({ id: 'u-1', email: '', name: '', globalRole: 'StandardUser', tenantId: 't-1', assignments: {}, ...over }) as UserIdentity
const tenantAdmin = person({ globalRole: 'TenantAdmin' })

function wrapper(user: UserIdentity = tenantAdmin) {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  return ({ children }: { children: ReactNode }) => (
    <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL }}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ABACContext.Provider>
  )
}

const apiError = (status: number, code?: string) =>
  Object.assign(new Error('request failed'), { response: { status, data: { statusCode: status, ...(code ? { code } : {}) } } })

const callsTo = (url: string) => apiGet.mock.calls.filter(([u]) => u === url)

beforeEach(() => {
  apiGet.mockReset()
})

describe('GET /staff/summary', () => {
  it('reads the summary route with the school id and nothing else', async () => {
    apiGet.mockResolvedValue(summary)
    await getStaffSummary(SCHOOL)
    expect(apiGet).toHaveBeenCalledWith('/staff/summary', { schoolId: SCHOOL })
  })

  it('returns the server counts', async () => {
    apiGet.mockResolvedValue(summary)
    const { result } = renderHook(() => useStaffSummary(SCHOOL), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.data).toEqual(summary))
    expect(callsTo('/staff')).toHaveLength(0)
  })

  it('waits for a school', () => {
    renderHook(() => useStaffSummary(null), { wrapper: wrapper() })
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('is not requested for a role outside the school leaders, and says the counts are restricted', () => {
    for (const role of ['Accountant', 'Teacher'] as const) {
      const { result } = renderHook(() => useStaffSummary(SCHOOL), { wrapper: wrapper(person({ assignments: { [SCHOOL]: role } })) })
      expect(result.current.restricted).toBe(true)
    }
    expect(callsTo('/staff/summary')).toHaveLength(0)
  })

  it('is requested for the school Principal', async () => {
    apiGet.mockResolvedValue(summary)
    const { result } = renderHook(() => useStaffSummary(SCHOOL), { wrapper: wrapper(person({ assignments: { [SCHOOL]: 'Principal' } })) })
    await waitFor(() => expect(result.current.data).toEqual(summary))
    expect(result.current.restricted).toBe(false)
  })

  it('does not retry STAFF_SUMMARY_RESTRICTED', async () => {
    apiGet.mockRejectedValue(apiError(403, 'STAFF_SUMMARY_RESTRICTED'))
    const { result } = renderHook(() => useStaffSummary(SCHOOL), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(callsTo('/staff/summary')).toHaveLength(1)
    expect(result.current.restricted).toBe(true)
  })

  it('retries other failures', async () => {
    apiGet.mockRejectedValue(apiError(503))
    const { result } = renderHook(() => useStaffSummary(SCHOOL), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(callsTo('/staff/summary')).toHaveLength(3)
  })
})

describe('staffing ratio students', () => {
  it('reads total enrolled from the dashboard overview for the current year', async () => {
    apiGet.mockImplementation(async (url: string) => {
      if (url === `/schools/${SCHOOL}/academic-years/current`) {
        return { yearId: 'year-1', schoolId: SCHOOL, name: '2083', startDate: '2026-04-14', endDate: '2027-04-13', isCurrent: true, status: 'active' }
      }
      if (url === '/academics/dashboard/overview') {
        return {
          schoolId: SCHOOL,
          academicYearId: 'year-1',
          date: '2026-11-23',
          enrollment: { totalEnrolled: 261, byGradeLevel: {}, byStatus: { enrolled: 261 }, recentEnrollments: 0, recentWithdrawals: 0 },
          activeSectionsCount: 14,
          attendance: null,
          _cached: false,
        }
      }
      throw new Error(`unexpected ${url}`)
    })
    const { result } = renderHook(() => useSchoolEnrolledTotal(SCHOOL), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.data).toBe(261))
    expect(callsTo('/academics/dashboard/overview')[0][1]).toEqual({
      schoolId: SCHOOL,
      academicYearId: 'year-1',
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    })
    expect(apiGet.mock.calls.some(([u]) => String(u).includes('/enrollments/summary'))).toBe(false)
  })
})
