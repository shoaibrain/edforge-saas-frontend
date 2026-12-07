import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const service = vi.hoisted(() => ({
  getAcademicsOverview: vi.fn(async () => ({})),
  getAttendanceOverview: vi.fn(async () => ({ sections: [] })),
  getTeacherSections: vi.fn(async () => ({ items: [] })),
  getYearClassrooms: vi.fn(async () => []),
}))
vi.mock('../../services/home.service', () => service)
vi.mock('../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'Asia/Kathmandu' }) }))

import { useAcademicsSnapshot, useSectionAttendanceItems } from '../useHomeData'

const originalTz = process.env.TZ

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('Home asks for the school day', () => {
  beforeEach(() => {
    process.env.TZ = 'America/Chicago'
    vi.useFakeTimers({ toFake: ['Date'] })
    // 20:30 on 23 November in Chicago is already 24 November in Kathmandu.
    vi.setSystemTime(new Date('2026-11-24T02:30:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    process.env.TZ = originalTz
  })

  it('dashboard/overview gets the school date, not the browser date', async () => {
    renderHook(() => useAcademicsSnapshot('school-1', 'year-1'), { wrapper })
    await waitFor(() => expect(service.getAcademicsOverview).toHaveBeenCalledWith('school-1', 'year-1', '2026-11-24'))
  })

  it('attendance/overview gets the school date, not the browser date', async () => {
    renderHook(() => useSectionAttendanceItems('school-1', 'year-1'), { wrapper })
    await waitFor(() => expect(service.getAttendanceOverview).toHaveBeenCalledWith('school-1', 'year-1', '2026-11-24'))
  })
})

describe('staff on staff from the staff summary (#921)', () => {
  it('adds up the people whose employment has not ended, role by role', async () => {
    const { staffOnStaffFromSummary } = await import('../useHomeData')
    const byRole = {
      teacher: { active: 18, inactive: 2 },
      principal: { active: 1, inactive: 0 },
      staff: { active: 5, inactive: 1 },
    }
    expect(staffOnStaffFromSummary({ byRole } as never)).toBe(24)
  })

  it('says nothing for an older server that sends no byRole', async () => {
    const { staffOnStaffFromSummary } = await import('../useHomeData')
    expect(staffOnStaffFromSummary({} as never)).toBeUndefined()
    expect(staffOnStaffFromSummary(undefined)).toBeUndefined()
  })
})
