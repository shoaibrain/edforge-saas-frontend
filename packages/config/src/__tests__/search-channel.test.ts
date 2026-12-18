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
