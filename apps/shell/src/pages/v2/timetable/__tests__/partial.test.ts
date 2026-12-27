import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useDayPlan } from '../school/useDayPlan'

const day = vi.hoisted(() => ({ current: {} as Record<string, unknown>, fetchNextPage: vi.fn(), refetch: vi.fn() }))

vi.mock('../../../../hooks/useSchoolTimetable', () => ({ useSchoolTimetable: () => ({ ...day.current, fetchNextPage: day.fetchNextPage, refetch: day.refetch }) }))
vi.mock('../../../../hooks/useClassPeriods', () => ({ useClassPeriods: () => ({ data: { items: [] }, isPending: false }) }))

const page = { periods: [] }

describe('useDayPlan', () => {
  it('fails the whole day when a later page fails, and asks for that page again', () => {
    day.current = { data: { pages: [page] }, hasNextPage: true, isError: true, isPending: false }
    const { result } = renderHook(() => useDayPlan('school', '2027-02-10', [], true))
    expect(result.current.failed).toBe(true)
    expect(result.current.loading).toBe(false)
    result.current.retry()
    expect(day.fetchNextPage).toHaveBeenCalled()
  })

  it('keeps a whole day that only failed to refresh', () => {
    day.current = { data: { pages: [page] }, hasNextPage: false, isError: true, isPending: false }
    const { result } = renderHook(() => useDayPlan('school', '2027-02-10', [], true))
    expect(result.current.failed).toBe(false)
  })
})
