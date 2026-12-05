/**
 * NET-6 (#752): generating the calendar refetched the open calendar-dates
 * list several times, one invalidation after another cancelling the read
 * before. One invalidation now refetches each open query once.
 */
import { describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useCalendarDates, useGenerateCalendar, useUpdateCalendarDate } from '../useCalendar'

const io = vi.hoisted(() => ({ dates: 0 }))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }))
vi.mock('../../services/calendar.service', () => ({
  getCalendarDates: vi.fn(async () => {
    io.dates++
    await new Promise((r) => setTimeout(r, 5))
    return { items: [], hasMore: false }
  }),
  generateCalendar: vi.fn(async () => ({ instructionalDays: 180, holidays: 20, weekends: 52, warnings: [] })),
  updateCalendarDate: vi.fn(async (_schoolId: string, date: string) => ({ date, isInstructionalDay: false })),
  getCalendarStats: vi.fn(),
  getLocaleHolidays: vi.fn(),
  getAcademicSessions: vi.fn(),
  createAcademicSession: vi.fn(),
  updateAcademicSession: vi.fn(),
  deleteAcademicSession: vi.fn(),
}))
vi.mock('../../services/tenant.service', () => ({ createHoliday: vi.fn(), deleteHoliday: vi.fn(), getHolidays: vi.fn(), getHolidaySeeds: vi.fn(), updateGradingPeriod: vi.fn() }))

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(
    () => ({
      list: useCalendarDates('school-1', { academicYearId: 'y1' }),
      generate: useGenerateCalendar('school-1'),
      update: useUpdateCalendarDate('school-1'),
    }),
    { wrapper },
  )
}

describe('calendar writes refetch the open dates once (NET-6)', () => {
  it('generating reads the dates list once more, not once per invalidation', async () => {
    io.dates = 0
    const { result } = setup()
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true))
    expect(io.dates).toBe(1)

    await act(async () => {
      await result.current.generate.mutateAsync({ yearId: 'y1', data: {} as never })
    })
    await waitFor(() => expect(result.current.list.isFetching).toBe(false))
    expect(io.dates).toBe(2)
  })

  it('editing one day reads the dates list once more', async () => {
    io.dates = 0
    const { result } = setup()
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true))

    await act(async () => {
      await result.current.update.mutateAsync({ date: '2026-12-04', data: {} as never })
    })
    await waitFor(() => expect(result.current.list.isFetching).toBe(false))
    expect(io.dates).toBe(2)
  })
})
