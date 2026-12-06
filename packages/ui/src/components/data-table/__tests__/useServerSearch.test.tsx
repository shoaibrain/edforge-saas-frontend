import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { anySignal, normalizeServerSearch, useServerSearch } from '../hooks/useServerSearch'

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

describe('useServerSearch abort (S6-04)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/finance/payments')
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('aborts the read for the old term when new input is sent, and keeps one signal per term', () => {
    const { result } = renderHook(() => useServerSearch('finance.payments'))
    act(() => result.current.setValue('Sun'))
    act(() => vi.advanceTimersByTime(300))
    const sun = result.current.signal
    expect(sun.aborted).toBe(false)

    // Typing alone does not stop the read in flight; the new term does.
    act(() => result.current.setValue('Sunita'))
    expect(sun.aborted).toBe(false)
    act(() => vi.advanceTimersByTime(300))
    expect(result.current.search).toBe('Sunita')
    expect(sun.aborted).toBe(true)
    const sunita = result.current.signal
    expect(sunita.aborted).toBe(false)

    // The same term again (a trailing space) keeps its read.
    act(() => result.current.setValue('Sunita '))
    act(() => vi.advanceTimersByTime(300))
    expect(result.current.signal).toBe(sunita)
    expect(sunita.aborted).toBe(false)
  })

  it('aborts on clear, on unmount and when the parent signal aborts', () => {
    const parent = new AbortController()
    const { result, unmount } = renderHook(() => useServerSearch('finance.payments', { signal: parent.signal }))
    act(() => result.current.setValue('Thapa'))
    act(() => vi.advanceTimersByTime(300))
    const thapa = result.current.signal
    act(() => result.current.clear())
    expect(thapa.aborted).toBe(true)

    const cleared = result.current.signal
    expect(cleared.aborted).toBe(false)
    act(() => parent.abort())
    expect(cleared.aborted).toBe(true)

    const second = renderHook(() => useServerSearch('finance.payments'))
    const live = second.result.current.signal
    second.unmount()
    expect(live.aborted).toBe(true)
    unmount()
  })

  it('anySignal aborts when either signal does', () => {
    const query = new AbortController()
    const search = new AbortController()
    const both = anySignal(query.signal, search.signal, undefined)
    expect(both.aborted).toBe(false)
    search.abort()
    expect(both.aborted).toBe(true)
    const already = anySignal(search.signal, new AbortController().signal)
    expect(already.aborted).toBe(true)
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
