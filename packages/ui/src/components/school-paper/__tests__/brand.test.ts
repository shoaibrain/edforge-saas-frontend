import { describe, expect, it } from 'vitest'
import {
  brandFromSchool,
  contrastRatio,
  inkOnFill,
  inkOnPaper,
  monogramOf,
  PAPER,
  paperColors,
  pick,
} from '../brand'

describe('contrastRatio', () => {
  it('is 21 for black on white and 1 for a colour on itself', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#1d3a6e', '#1d3a6e')).toBeCloseTo(1, 5)
  })
})

describe('inkOnPaper (SP-3)', () => {
  it('keeps a dark brand as it is', () => {
    expect(inkOnPaper('#1d3a6e')).toBe('#1d3a6e')
  })

  it('darkens a pale yellow until it reads at 4.5:1 on white', () => {
    const ink = inkOnPaper('#f2c84b')
    expect(ink).not.toBe('#f2c84b')
    expect(contrastRatio(ink, '#ffffff')).toBeGreaterThanOrEqual(4.5)
  })

  it('reads at 4.5:1 for any colour a school could pick', () => {
    for (const c of ['#ffffff', '#ffff00', '#00ff00', '#00ffff', '#ff0000', '#c9a227', '#7a2331', '#1f6b45']) {
      expect(contrastRatio(inkOnPaper(c), '#ffffff')).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('falls back to the paper ink for a colour that is not #RRGGBB', () => {
    expect(inkOnPaper('navy')).toBe(PAPER.ink)
    expect(inkOnPaper('#abc')).toBe(PAPER.ink)
  })
})

describe('inkOnFill (SP-3)', () => {
  it('puts white words on a dark brand and near-black words on a pale one', () => {
    expect(inkOnFill('#1d3a6e')).toBe('#ffffff')
    expect(inkOnFill('#f2c84b')).toBe(PAPER.onLight)
  })

  it('always reads at 4.5:1 on the fill', () => {
    for (const c of ['#7a2331', '#1f6b45', '#f2c84b', '#2b6f7a', '#808080', '#c9a227']) {
      expect(contrastRatio(inkOnFill(c), c)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('paperColors', () => {
  it('marks a dark band dark and a pale band light, for the chrome glass (DK-7)', () => {
    expect(paperColors({ color: '#1d3a6e' }).fillSurface).toBe('dark')
    expect(paperColors({ color: '#f2c84b' }).fillSurface).toBe('light')
  })

  it('rules with the accent when the school has one, else its colour', () => {
    expect(paperColors({ color: '#7a2331', accent: '#c9a227' }).rule).toBe('#c9a227')
    expect(paperColors({ color: '#7a2331' }).rule).toBe('#7a2331')
  })
})

describe('monogramOf', () => {
  it('uses the school monogram when it has one', () => {
    expect(monogramOf({ monogram: 'ज', name: { en: 'Janata Secondary School' } })).toBe('ज')
  })

  it('takes up to three initials of an English name', () => {
    expect(monogramOf({ name: { en: 'Scoggins Middle School' } })).toBe('SMS')
    expect(monogramOf({ name: { en: 'Hillside Boarding School of Pokhara' } })).toBe('HBS')
  })

  it('takes the first Devanagari letter of a Nepali-only name', () => {
    expect(monogramOf({ name: { ne: 'जनता माध्यमिक विद्यालय' } })).toBe('ज')
  })
})

describe('pick', () => {
  it('reads the paper language and falls back to the other', () => {
    expect(pick({ en: 'A', ne: 'आ' }, 'ne')).toBe('आ')
    expect(pick({ en: 'A' }, 'ne')).toBe('A')
    expect(pick({ ne: 'आ' }, 'en')).toBe('आ')
    expect(pick(undefined, 'en')).toBe('')
  })
})

describe('brandFromSchool', () => {
  it('maps the identity API school and its branding', () => {
    const brand = brandFromSchool(
      {
        name: 'Scoggins',
        logoUrl: 'https://cdn.example/logo.png',
        branding: {
          formalName: 'Scoggins Middle School',
          addressLines: ['Lazimpat', 'Kathmandu'],
          phone: '01-4412345',
          tagline: 'Learning with purpose',
          colorPalette: { primary: '#1d3a6e', accent: '#c9a227' },
        },
      },
      '#24211d',
      { name: { ne: 'स्कगिन्स माध्यमिक विद्यालय' } },
    )
    expect(brand).toMatchObject({
      name: { en: 'Scoggins Middle School', ne: 'स्कगिन्स माध्यमिक विद्यालय' },
      motto: { en: 'Learning with purpose' },
      address: { en: 'Lazimpat, Kathmandu · 01-4412345' },
      color: '#1d3a6e',
      accent: '#c9a227',
      logoUrl: 'https://cdn.example/logo.png',
    })
  })

  it('files a Devanagari name under ne and uses the fallback colour without a palette', () => {
    const brand = brandFromSchool({ name: 'जनता माध्यमिक विद्यालय' }, '#1f6b45')
    expect(brand.name).toEqual({ ne: 'जनता माध्यमिक विद्यालय' })
    expect(brand.color).toBe('#1f6b45')
    expect(brand.motto).toBeUndefined()
  })
})
