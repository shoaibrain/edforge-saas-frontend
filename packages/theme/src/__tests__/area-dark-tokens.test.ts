import { describe, expect, it } from 'vitest'
import { resolveThemes, rgbOf } from '../token-themes.mjs'

const THEMES = resolveThemes() as Record<string, Record<string, string>>

describe('landing v3.1 dark area tokens', () => {
  it.each(['academics', 'people', 'finance'])('%s area reads the mark colour in every theme', (area) => {
    for (const theme of Object.values(THEMES)) {
      expect(rgbOf(theme, `area-${area}`)).toEqual(rgbOf(theme, `area-${area}-mark`))
    }
  })

  it('keeps the light values', () => {
    expect(rgbOf(THEMES.light, 'area-academics')).toEqual([92, 57, 169])
    expect(rgbOf(THEMES.light, 'area-finance-tile')).toEqual([63, 128, 216])
  })
})
