import { afterEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useV2ChartColors } from '../useV2ChartColors'

describe('useV2ChartColors', () => {
  afterEach(() => document.documentElement.classList.remove('dark'))

  it('follows the dark class on the document', async () => {
    const { result } = renderHook(() => useV2ChartColors())
    expect(result.current.line).toBe('#2f7d84')
    expect(result.current.tooltipBg).toBe('#ffffff')

    await act(async () => {
      document.documentElement.classList.add('dark')
      await Promise.resolve()
    })
    expect(result.current.line).toBe('#4f9ea3')
    expect(result.current.tooltipBg).toBe('#22302c')
  })

  it('gives five distinct series colours per theme', () => {
    const { result } = renderHook(() => useV2ChartColors())
    expect(new Set(result.current.series).size).toBe(5)
  })
})
