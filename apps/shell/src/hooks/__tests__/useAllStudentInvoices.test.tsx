/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useAllStudentInvoices } from '../useAllStudentInvoices'
import { deriveBalanceInsight } from '../../pages/portal-shared/insights'

const mockState = vi.hoisted(() => ({
  items: [] as Array<{ id: string; status: string; amountDue: number; dueDate: string }>,
  hasMore: false,
  isLoading: false,
  isFetchingNextPage: false,
  error: null as Error | null,
  loadMore: vi.fn(),
}))

vi.mock('../usePayments', () => ({
  useInvoices: () => ({
    data: mockState.isLoading && mockState.items.length === 0
      ? undefined
      : { items: mockState.items, hasMore: mockState.hasMore },
    isLoading: mockState.isLoading,
    isFetching: mockState.isFetchingNextPage,
    error: mockState.error,
    refetch: vi.fn(),
    hasMore: mockState.hasMore,
    loadMore: mockState.loadMore,
    partial: mockState.hasMore,
    isFetchingNextPage: mockState.isFetchingNextPage,
    totalLoaded: mockState.items.length,
  }),
}))

function makeInvoices(count: number, amountDue = 100) {
  return Array.from({ length: count }, (_, i) => ({
    id: `inv-${i + 1}`,
    status: 'issued',
    amountDue,
    dueDate: '2099-01-01',
  }))
}

describe('useAllStudentInvoices (FE#1095)', () => {
  beforeEach(() => {
    mockState.items = []
    mockState.hasMore = false
    mockState.isLoading = false
    mockState.isFetchingNextPage = false
    mockState.error = null
    mockState.loadMore.mockReset()
  })

  it('drains all pages when hasMore is true, stays loading while draining, and sums all 60 invoices', () => {
    // Page 1: 50 invoices, hasMore = true
    mockState.items = makeInvoices(50, 100)
    mockState.hasMore = true

    const { result, rerender } = renderHook(() => useAllStudentInvoices('school-1', 'stu-1'))

    expect(mockState.loadMore).toHaveBeenCalledTimes(1)
    expect(result.current.isLoading).toBe(true)
    expect(result.current.isDraining).toBe(true)

    // Page 2 arrives: 60 invoices total, hasMore = false
    act(() => {
      mockState.items = makeInvoices(60, 100)
      mockState.hasMore = false
      rerender()
    })

    expect(result.current.isLoading).toBe(false)
    expect(result.current.isDraining).toBe(false)
    expect(result.current.data?.items).toHaveLength(60)

    const balance = deriveBalanceInsight(result.current.data?.items, (n) => `NPR ${n}`)
    expect(balance.display).toBe('NPR 6000')
  })

  it('withholds partial items and reports isPartialError if a later page fails mid-drain', () => {
    mockState.items = makeInvoices(50, 100)
    mockState.hasMore = true
    mockState.error = new Error('Network error')

    const { result } = renderHook(() => useAllStudentInvoices('school-1', 'stu-1'))

    expect(result.current.isLoading).toBe(false)
    expect(result.current.isDraining).toBe(false)
    expect(result.current.isPartialError).toBe(true)
    expect(result.current.data).toBeUndefined()
  })
})
