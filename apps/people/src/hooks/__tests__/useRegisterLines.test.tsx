import { describe, it, expect } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useRegisterLines } from '../useRegisterLines'
import type { RegisterLine } from '../../lib/people'

const line = (id: string, status: RegisterLine['status']) => ({ row: { id }, status, saved: false }) as unknown as RegisterLine
const statuses = (lines: RegisterLine[]) => lines.map((l) => l.status)

describe('useRegisterLines', () => {
  const first = [line('a', 'present'), line('b', 'present')]
  const reread = [line('a', 'present'), line('b', 'late')]
  const render = () => renderHook(({ base, day }) => useRegisterLines(base, day), { initialProps: { base: first, day: 'd1' } })

  it('keeps the person’s changes over a reread of the same day', () => {
    const { result, rerender } = render()
    act(() => result.current.change('a', { status: 'absent' }))
    rerender({ base: reread, day: 'd1' })
    expect(statuses(result.current.lines)).toEqual(['absent', 'late'])
    expect(result.current.dirty).toBe(true)
  })

  it('takes the read once the changes are saved', () => {
    const { result, rerender } = render()
    act(() => result.current.change('b', { status: 'absent' }))
    act(() => result.current.saved())
    expect(statuses(result.current.lines)).toEqual(['present', 'absent'])
    expect(result.current.dirty).toBe(false)
    rerender({ base: reread, day: 'd1' })
    expect(statuses(result.current.lines)).toEqual(['present', 'late'])
  })

  it('keeps what was marked after the save was sent, still unsaved', () => {
    const { result, rerender } = render()
    act(() => result.current.change('a', { status: 'absent' }))
    const sent = result.current.saved
    act(() => result.current.change('b', { status: 'half_day' }))
    act(() => sent())
    expect(result.current.dirty).toBe(true)
    rerender({ base: reread, day: 'd1' })
    expect(statuses(result.current.lines)).toEqual(['present', 'half_day'])
    expect(result.current.dirty).toBe(true)
  })

  it('forgets marks left behind on another day', () => {
    const { result, rerender } = render()
    act(() => result.current.change('a', { status: 'absent' }))
    rerender({ base: reread, day: 'd2' })
    rerender({ base: first, day: 'd1' })
    expect(statuses(result.current.lines)).toEqual(['present', 'present'])
    expect(result.current.dirty).toBe(false)
  })
})
