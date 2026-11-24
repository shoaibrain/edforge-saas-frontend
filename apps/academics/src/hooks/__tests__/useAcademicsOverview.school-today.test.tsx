import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

const service = vi.hoisted(() => ({
  getDashboardOverview: vi.fn(async () => ({})),
  getEnrollmentSummary: vi.fn(),
  getSections: vi.fn(),
  getAttendanceSummary: vi.fn(),
  getAttendanceAlerts: vi.fn(),
  getAttendanceTrend: vi.fn(async () => []),
}))
vi.mock('../../services/academics.service', () => service)
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))

import { useAcademicsOverview, useAttendanceTrendData } from '../useAcademicsOverview'

const originalTz = process.env.TZ

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('the Academics dashboard asks for the school day', () => {
  beforeEach(() => {
    process.env.TZ = 'America/Chicago'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T02:30:00Z'))
    broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
  })

  afterEach(() => {
    vi.useRealTimers()
    resetSchoolContext()
    process.env.TZ = originalTz
  })

  it('dashboard/overview gets the date Classrooms uses', async () => {
    renderHook(() => useAcademicsOverview('school-1', 'year-1'), { wrapper })
    await waitFor(() => expect(service.getDashboardOverview).toHaveBeenCalledWith('school-1', 'year-1', '2026-11-24'))
  })

  it('the 30-day trend ends on the school day', async () => {
    renderHook(() => useAttendanceTrendData('school-1'), { wrapper })
    await waitFor(() => expect(service.getAttendanceTrend).toHaveBeenCalledWith('school-1', '2026-10-25', '2026-11-24'))
  })
})
