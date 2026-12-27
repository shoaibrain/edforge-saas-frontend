import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { getDockPlace, publishDockPlace, setDockOwnsBack, setDockOwnsSearch, subscribeDock, useDockOwnsBack, useDockOwnsSearch, useDockPlace, useDockPlaceValue, useFramePage, useFramePageValue, type DockPlace } from '../dock-place'

const list: DockPlace = { shape: 'list', kind: 'Student' }

// The hooks are still mounted here (cleanup runs after), so the reset is an update too.
afterEach(() => {
  act(() => {
    setDockOwnsSearch(false)
    setDockOwnsBack(false)
  })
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
    h.update({ shape: 'record', kind: 'Student', state: 'owes', searchLabel: 'Name or ID', jobs: { Remind: { onPress: () => 2 }, Take: { onPress: () => 3 } } })
    expect(listener).toHaveBeenCalledTimes(3)
    h.update({ shape: 'record', kind: 'Student', state: 'owes', searchLabel: 'Name or ID', moreLook: 'record', jobs: { Remind: { onPress: () => 2 }, Take: { onPress: () => 3 } } })
    expect(listener).toHaveBeenCalledTimes(4)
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

describe('useDockOwnsBack', () => {
  it('follows the shell', () => {
    const { result } = renderHook(() => useDockOwnsBack())
    expect(result.current).toBe(false)
    act(() => setDockOwnsBack(true))
    expect(result.current).toBe(true)
  })
})

describe('useFramePage', () => {
  it('the frame draws the margins while a v2 page is mounted, wide when it asks, and none after', () => {
    const frame = renderHook(() => useFramePageValue())
    expect(frame.result.current).toBeNull()
    const page = renderHook(({ wide }) => useFramePage({ wide }), { initialProps: { wide: false } })
    expect(frame.result.current).toEqual({ wide: false })
    page.rerender({ wide: true })
    expect(frame.result.current).toEqual({ wide: true })
    page.unmount()
    expect(frame.result.current).toBeNull()
  })

  it('a page mounting before the last unmounts hands back cleanly', () => {
    const frame = renderHook(() => useFramePageValue())
    const a = renderHook(() => useFramePage({ wide: true }))
    const b = renderHook(() => useFramePage())
    expect(frame.result.current).toEqual({ wide: false })
    b.unmount()
    expect(frame.result.current).toEqual({ wide: true })
    a.unmount()
    expect(frame.result.current).toBeNull()
  })
})
