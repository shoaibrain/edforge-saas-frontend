import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useChartColors } from '../useChartColors'

const light = ['1 1 1', '2 2 2', '3 3 3', '4 4 4', '5 5 5', '6 6 6']
const dark = ['11 11 11', '12 12 12', '13 13 13', '14 14 14', '15 15 15', '16 16 16']
let style: HTMLStyleElement

beforeEach(() => {
  const decls = (v: string[]) => v.map((rgb, i) => `--chart-cat-${i + 1}: ${rgb};`).join(' ')
  style = document.createElement('style')
  style.textContent = `:root { ${decls(light)} } .dark { ${decls(dark)} }`
  document.head.appendChild(style)
})

afterEach(() => {
  document.documentElement.classList.remove('dark')
  style.remove()
})

describe('useChartColors', () => {
  it('returns the six categorical tokens and follows the dark class', async () => {
    const { result } = renderHook(() => useChartColors())
    expect(result.current).toEqual(light.map((rgb) => `rgb(${rgb})`))

    await act(async () => {
      document.documentElement.classList.add('dark')
      await Promise.resolve()
    })
    expect(result.current).toEqual(dark.map((rgb) => `rgb(${rgb})`))
  })

  it('falls back to currentColor when a token is missing', () => {
    style.remove()
    const { result } = renderHook(() => useChartColors())
    expect(result.current).toHaveLength(6)
    expect(result.current.every((c) => c === 'currentColor')).toBe(true)
  })
})
