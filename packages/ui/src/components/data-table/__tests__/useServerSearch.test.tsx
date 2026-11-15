import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { normalizeServerSearch, useServerSearch } from '../hooks/useServerSearch'

describe('useServerSearch', () => {
  beforeEach(() => {
    localStorage.clear()
    window.history.replaceState({ key: 'k1' }, '', '/finance/payments')
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('debounces 300 ms, then puts the term in ?q= and keeps the history state', () => {
    const { result } = renderHook(() => useServerSearch('finance.payments'))
    act(() => result.current.setValue('Sun'))
    act(() => result.current.setValue('Sunita'))
    expect(result.current.value).toBe('Sunita')
    expect(result.current.search).toBeUndefined()

    act(() => vi.advanceTimersByTime(299))
    expect(result.current.search).toBeUndefined()
    act(() => vi.advanceTimersByTime(1))
    expect(result.current.search).toBe('Sunita')
    expect(window.location.search).toBe('?q=Sunita')
    expect(window.history.state).toEqual({ key: 'k1' })
  })

  it('sends nothing below 2 characters, and clear() removes ?q=', () => {
    const { result } = renderHook(() => useServerSearch('finance.payments'))
    act(() => result.current.setValue(' s '))
    act(() => vi.advanceTimersByTime(300))
    expect(result.current.search).toBeUndefined()
    act(() => result.current.setValue('su'))
    act(() => vi.advanceTimersByTime(300))
    expect(result.current.search).toBe('su')
    act(() => result.current.clear())
    expect(result.current.value).toBe('')
    expect(result.current.search).toBeUndefined()
    expect(window.location.search).toBe('')
  })

  it('starts from the URL term at once (a shared or reloaded link)', () => {
    window.history.replaceState(null, '', '/finance/payments?status=refunded&q=Thapa')
    const { result } = renderHook(() => useServerSearch('finance.payments'))
    expect(result.current.value).toBe('Thapa')
    expect(result.current.search).toBe('Thapa')
    expect(result.current.tableProps.searchValue).toBe('Thapa')
  })

  it('never restores a search from localStorage, and drops one saved there before', () => {
    localStorage.setItem('dt:finance.payments', JSON.stringify({ v: 1, globalFilter: 'Yogesh', pageSize: 20 }))
    const { result } = renderHook(() => useServerSearch('finance.payments'))
    expect(result.current.value).toBe('')
    expect(JSON.parse(localStorage.getItem('dt:finance.payments') ?? '{}')).toEqual({ v: 1, pageSize: 20 })
  })

  it('normalizeServerSearch trims and enforces the minimum', () => {
    expect(normalizeServerSearch('  a ')).toBeUndefined()
    expect(normalizeServerSearch('  ab ')).toBe('ab')
  })
})

describe('lastPagePartial', () => {
  it('reads `partial` from the last page only', async () => {
    const { lastPagePartial } = await import('../hooks/useServerSearch')
    expect(lastPagePartial(undefined)).toBe(false)
    expect(lastPagePartial({ pages: [{ partial: true }, { items: [] }] })).toBe(false)
    expect(lastPagePartial({ pages: [{ items: [] }, { partial: true }] })).toBe(true)
  })
})
