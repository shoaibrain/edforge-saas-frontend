import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useV2ChartColors } from '../useV2ChartColors'

const TOKENS = {
  light: { tint: '43 111 122', 'background-elevated': '255 255 255', 'crayon-blue': '72 106 217', 'crayon-violet': '117 79 197', 'crayon-gold': '206 145 51', 'crayon-orange': '229 132 77' },
  dark: { tint: '95 176 181', 'background-elevated': '35 43 42', 'crayon-blue': '111 136 224', 'crayon-violet': '148 121 214', 'crayon-gold': '209 160 82', 'crayon-orange': '224 143 98' },
}

let style: HTMLStyleElement

beforeEach(() => {
  const decls = (t: Record<string, string>) => Object.entries(t).map(([k, v]) => `--${k}: ${v};`).join(' ')
  style = document.createElement('style')
  style.textContent = `:root { ${decls(TOKENS.light)} } .dark { ${decls(TOKENS.dark)} }`
  document.head.appendChild(style)
})

afterEach(() => {
  document.documentElement.classList.remove('dark')
  style.remove()
})

describe('useV2ChartColors', () => {
  it('reads the live theme tokens and follows the dark class', async () => {
    const { result } = renderHook(() => useV2ChartColors())
    expect(result.current.line).toBe('rgb(43 111 122)')
    expect(result.current.tooltipBg).toBe('rgb(255 255 255)')

    await act(async () => {
      document.documentElement.classList.add('dark')
      await Promise.resolve()
    })
    expect(result.current.line).toBe('rgb(95 176 181)')
    expect(result.current.tooltipBg).toBe('rgb(35 43 42)')
  })

  it('leads the series with the brand tint and gives five distinct colours', () => {
    const { result } = renderHook(() => useV2ChartColors())
    expect(result.current.series[0]).toBe(result.current.line)
    expect(new Set(result.current.series).size).toBe(5)
  })
})
