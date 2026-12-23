import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { getDockPlace, publishDockPlace, setDockOwnsSearch, subscribeDock, useDockOwnsSearch, useDockPlace, useDockPlaceValue, type DockPlace } from '../dock-place'

const list: DockPlace = { shape: 'list', kind: 'Student' }

afterEach(() => {
  setDockOwnsSearch(false)
})

describe('publishDockPlace', () => {
  it('the newest page wins, and releasing hands back to the one before', () => {
    const a = publishDockPlace(list)
    const b = publishDockPlace({ shape: 'task', kind: 'Invoice' })
    expect(getDockPlace()?.shape).toBe('task')
    b.release()
    expect(getDockPlace()).toBe(list)
    a.release()
    expect(getDockPlace()).toBeNull()
  })

  it('a new handler alone redraws nothing; a new word or state does', () => {
    const listener = vi.fn()
    const off = subscribeDock(listener)
    const h = publishDockPlace({ shape: 'record', kind: 'Student', jobs: { Remind: { onPress: () => 1 } } })
    listener.mockClear()
    h.update({ shape: 'record', kind: 'Student', jobs: { Remind: { onPress: () => 2 } } })
    expect(listener).not.toHaveBeenCalled()
    h.update({ shape: 'record', kind: 'Student', state: 'owes', jobs: { Remind: { onPress: () => 2 } } })
    expect(listener).toHaveBeenCalledTimes(1)
    h.update({ shape: 'record', kind: 'Student', state: 'owes', jobs: { Remind: { onPress: () => 2 }, Take: { onPress: () => 3 } } })
    expect(listener).toHaveBeenCalledTimes(2)
    h.release()
    off()
  })

  it('releasing twice is harmless', () => {
    const h = publishDockPlace(list)
    h.release()
    h.release()
    expect(getDockPlace()).toBeNull()
  })
})

describe('useDockPlace', () => {
  it('says where you are while mounted, before paint, and stops on unmount', () => {
    const shell = renderHook(() => useDockPlaceValue())
    const page = renderHook(({ place }) => useDockPlace(place), { initialProps: { place: { shape: 'task', kind: 'Invoice' } as DockPlace | null } })
    expect(shell.result.current?.shape).toBe('task')
    page.rerender({ place: { shape: 'task', kind: 'Invoice', state: 'review' } })
    expect(shell.result.current?.state).toBe('review')
    page.rerender({ place: null })
    expect(shell.result.current).toBeNull()
    page.rerender({ place: list })
    expect(shell.result.current).toBe(list)
    page.unmount()
    expect(shell.result.current).toBeNull()
  })
})

describe('useDockOwnsSearch', () => {
  it('follows the shell', () => {
    const { result } = renderHook(() => useDockOwnsSearch())
    expect(result.current).toBe(false)
    act(() => setDockOwnsSearch(true))
    expect(result.current).toBe(true)
  })
})
