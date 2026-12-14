import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type * as DateUtils from '@edforge/date-utils'
import type * as AcademicsService from '../../services/academics.service'

const mocks = vi.hoisted(() => ({
  getDashboardOverview: vi.fn(),
}))

vi.mock('@edforge/abac', () => ({
  usePermission: () => true,
}))

vi.mock('@edforge/date-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof DateUtils>()
  return { ...actual, useSchoolToday: () => '2026-12-14' }
})

vi.mock('../../services/academics.service', async (importOriginal) => {
  const actual = await importOriginal<typeof AcademicsService>()
  return { ...actual, getDashboardOverview: mocks.getDashboardOverview }
})

import { useAcademicsOverview } from '../useAcademicsOverview'

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('useAcademicsOverview null attendanceRate (#1116)', () => {
  it('returns todayAttendanceRate as null when attendance.attendanceRate is null', async () => {
    mocks.getDashboardOverview.mockResolvedValue({
      schoolId: 'school-1',
      academicYearId: 'ay-1',
      date: '2026-12-14',
      enrollment: { totalEnrolled: 120, recentEnrollments: 5, byGradeLevel: {}, byStatus: {} },
      activeSectionsCount: 6,
      attendance: {
        date: '2026-12-14',
        totalStudents: 120,
        totalRecorded: 0,
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
        halfDay: 0,
        remote: 0,
        attendanceRate: null,
      },
      _cached: false,
    })

    const { result } = renderHook(() => useAcademicsOverview('school-1', 'ay-1'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.todayAttendanceRate).toBeNull()
    expect(result.current.todayAttendanceSummary?.attendanceRate).toBeNull()
  })
})
