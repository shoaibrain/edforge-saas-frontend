import { describe, expect, it } from 'vitest'
import { readableOnWhite } from '../ReceiptPreview'

const ratio = (rgb: string) => {
  const [r, g, b] = rgb.match(/\d+/g)!.map(Number).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)
}

describe('readableOnWhite (#752 FIN-5)', () => {
  it('darkens a light brand colour until it reads at 4.5:1 on white', () => {
    const out = readableOnWhite('rgb(56,188,214)')
    expect(ratio(out)).toBeGreaterThanOrEqual(4.5)
    expect(readableOnWhite('#38bcd6')).toBe(out)
  })

  it('keeps a colour that already reads', () => {
    expect(readableOnWhite('#1e3a8a')).toBe('rgb(30, 58, 138)')
  })

  it('passes formats it cannot read', () => {
    expect(readableOnWhite('rgb(var(--tint))')).toBe('rgb(var(--tint))')
  })
})
