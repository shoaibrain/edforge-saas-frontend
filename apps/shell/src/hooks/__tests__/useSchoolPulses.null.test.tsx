import type { ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import type * as HomeService from '../../services/home.service'

const mocks = vi.hoisted(() => ({
  getCurrentAcademicYear: vi.fn(),
  getAttendanceOverview: vi.fn(),
  getYearClassrooms: vi.fn(),
  getAttendanceTrend: vi.fn(),
}))

vi.mock('../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'Asia/Kathmandu' }),
}))

vi.mock('../../services/home.service', async (importOriginal) => {
  const actual = await importOriginal<typeof HomeService>()
  return {
    ...actual,
    getCurrentAcademicYear: mocks.getCurrentAcademicYear,
    getAttendanceOverview: mocks.getAttendanceOverview,
    getYearClassrooms: mocks.getYearClassrooms,
    getAttendanceTrend: mocks.getAttendanceTrend,
  }
})

import { useSchoolPulses } from '../useSchoolPulses'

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

describe('useSchoolPulses null attendanceRate (#1116)', () => {
  it('excludes null attendanceRate days from the week sparkline', async () => {
    mocks.getCurrentAcademicYear.mockResolvedValue({ yearId: 'ay-1', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13', status: 'active' })
    mocks.getAttendanceOverview.mockResolvedValue({
      todaySummary: { date: '2026-12-14', totalStudents: 20, totalRecorded: 20, present: 18, absent: 2, late: 0, excused: 0, attendanceRate: 90 },
      sectionCompletion: { totalSections: 1, sectionsWithAttendance: 1, sections: [{ sectionId: 'sec-1', isComplete: true }] },
      isInstructionalDay: true,
    })
    mocks.getYearClassrooms.mockResolvedValue([{ sectionId: 'sec-1', isActive: true, currentEnrollment: 20 }])
    mocks.getAttendanceTrend.mockResolvedValue([
      { date: '2026-12-10', totalStudents: 20, totalRecorded: 20, present: 18, absent: 2, late: 0, excused: 0, attendanceRate: 90 },
      { date: '2026-12-11', totalStudents: 20, totalRecorded: 0, present: 0, absent: 0, late: 0, excused: 0, attendanceRate: null },
      { date: '2026-12-12', totalStudents: 20, totalRecorded: 20, present: 20, absent: 0, late: 0, excused: 0, attendanceRate: 100 },
    ])

    const seen = new Set(['school-1'])
    const { result } = renderHook(() => useSchoolPulses(['school-1'], seen, false), { wrapper: wrapper() })
    await waitFor(() => expect(result.current['school-1']?.week).toEqual([90, 100]))
  })
})
