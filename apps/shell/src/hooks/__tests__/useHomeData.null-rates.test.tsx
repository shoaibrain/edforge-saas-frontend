import type { ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import type * as HomeService from '../../services/home.service'
import type * as FinanceServices from '@edforge/finance-services'

const mocks = vi.hoisted(() => ({
  getAttendanceTrend: vi.fn(),
  getDashboardSummary: vi.fn(),
}))

vi.mock('../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'Asia/Kathmandu' }),
}))

vi.mock('../../services/home.service', async (importOriginal) => {
  const actual = await importOriginal<typeof HomeService>()
  return { ...actual, getAttendanceTrend: mocks.getAttendanceTrend }
})

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useDashboardSummary: (schoolId: string, opts: { academicYear?: string }, queryOpts?: { enabled?: boolean }) => {
      const data = queryOpts?.enabled === false ? undefined : mocks.getDashboardSummary(schoolId, opts)
      return { data, isLoading: false, isError: false }
    },
  }
})

import { markedRate, useFinanceSummary, useHomeAttendanceTrend } from '../useHomeData'

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('null rates as gaps, not 0% (#1116)', () => {
  it('useHomeAttendanceTrend keeps null rate as null and excludes nulls from summary', async () => {
    mocks.getAttendanceTrend.mockResolvedValue([
      { date: '2026-12-10', totalStudents: 30, totalRecorded: 30, present: 27, absent: 3, late: 0, excused: 0, attendanceRate: 90 },
      { date: '2026-12-11', totalStudents: 30, totalRecorded: 0, present: 0, absent: 0, late: 0, excused: 0, attendanceRate: null },
      { date: '2026-12-12', totalStudents: 30, totalRecorded: 30, present: 30, absent: 0, late: 0, excused: 0, attendanceRate: 100 },
    ])

    const { result } = renderHook(() => useHomeAttendanceTrend('school-1', true), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.chartData).toHaveLength(3))

    expect(result.current.chartData.map((d) => d.rate)).toEqual([90, null, 100])
    expect(result.current.summary).toEqual({ min: 90, max: 100, avg: 95 })
  })

  it('markedRate returns null when attendanceRate is null', () => {
    expect(markedRate({ attendanceRate: null, totalStudents: 30, totalRecorded: 5 })).toBeNull()
  })

  it('useFinanceSummary preserves null collectionRate instead of 0', () => {
    mocks.getDashboardSummary.mockReturnValue({
      totalInvoiced: 0,
      totalCollected: 0,
      outstanding: 0,
      overdue: 0,
      collectionRate: null,
    })

    const { result } = renderHook(() => useFinanceSummary('school-1', '2083'), { wrapper: wrapper() })
    expect(result.current.data?.collectionRate).toBeNull()
  })
})
