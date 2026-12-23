import { describe, expect, it, vi } from 'vitest'
import { isSearchAvailable, openSearch, registerSearch, subscribeSearch } from '../search-channel'

describe('search channel (DK-13)', () => {
  it('has no search until a surface registers, and opens the last one registered', () => {
    expect(isSearchAvailable()).toBe(false)
    expect(openSearch()).toBe(false)
    const listener = vi.fn()
    const unsubscribe = subscribeSearch(listener)
    const first = vi.fn()
    const second = vi.fn()
    const offFirst = registerSearch(first)
    const offSecond = registerSearch(second)
    expect(isSearchAvailable()).toBe(true)
    expect(openSearch()).toBe(true)
    expect(second).toHaveBeenCalledTimes(1)
    expect(first).not.toHaveBeenCalled()
    offSecond()
    openSearch()
    expect(first).toHaveBeenCalledTimes(1)
    offFirst()
    offFirst()
    expect(isSearchAvailable()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(4)
    unsubscribe()
  })
})

describe('list search', () => {
  it('holds the list on screen, last registered first, until it leaves', async () => {
    const { registerListSearch, currentListSearch, subscribeSearch } = await import('../search-channel')
    const heard = vi.fn()
    const stop = subscribeSearch(heard)
    const a = { noun: 'students', setQuery: vi.fn(), count: () => 438 }
    const b = { noun: 'invoices', setQuery: vi.fn(), count: () => 24 }
    const offA = registerListSearch(a)
    const offB = registerListSearch(b)
    expect(currentListSearch()).toBe(b)
    offB()
    expect(currentListSearch()).toBe(a)
    offA()
    expect(currentListSearch()).toBeNull()
    expect(heard).toHaveBeenCalledTimes(4)
    stop()
  })
})
