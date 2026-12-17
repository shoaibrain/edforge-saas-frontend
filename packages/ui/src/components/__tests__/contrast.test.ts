import { describe, expect, it } from 'vitest'
import * as wcag from 'wcag-contrast'
import { resolveThemes, rgbOf } from '../../../../theme/src/token-themes.mjs'

type Rgb = [number, number, number]
type ThemeName = 'light' | 'dark' | 'light-more-contrast' | 'dark-more-contrast'

interface ContrastFailure {
  theme: ThemeName
  kind: 'text' | 'ui'
  pair: string
  ratio: string
  required: number
}

function resolvedRgb(vars: Record<string, string>): Record<string, Rgb> {
  const out: Record<string, Rgb> = {}
  for (const name of Object.keys(vars)) {
    try {
      out[name] = rgbOf(vars, name) as Rgb
    } catch {
      // not a colour token (shadows, durations, glass materials)
    }
  }
  return out
}

const resolved = resolveThemes() as Record<ThemeName, Record<string, string>>
const rootTokens = resolvedRgb(resolved.light)
const darkOverrides = resolvedRgb(resolved.dark)

const themes: Record<ThemeName, Record<string, Rgb>> = {
  light: rootTokens,
  dark: darkOverrides,
  'light-more-contrast': resolvedRgb(resolved['light-more-contrast']),
  'dark-more-contrast': resolvedRgb(resolved['dark-more-contrast']),
}

function ratio(foreground: Rgb, background: Rgb): string {
  return wcag.rgb(foreground, background).toFixed(2)
}

function collectSupportedMatrixFailures(): ContrastFailure[] {
  const failures: ContrastFailure[] = []

  for (const [theme, tokens] of Object.entries(themes) as [ThemeName, Record<string, Rgb>][]) {
    const textPairs = [
      ['text-primary', 'background-primary'],
      ['text-secondary', 'background-primary'],
      ['text-tertiary', 'background-primary'],
      // text-tertiary is for background-secondary and -primary only (tokens.json note).
    ] as const

    for (const [fg, bg] of textPairs) {
      const value = Number(ratio(tokens[fg], tokens[bg]))
      if (value < 4.5) {
        failures.push({
          theme,
          kind: 'text',
          pair: `${fg} on ${bg}`,
          ratio: value.toFixed(2),
          required: 4.5,
        })
      }
    }

    const uiPairs = [
      ['border-primary', 'background-primary'],
      ['border-secondary', 'background-primary'],
      ['border-tertiary', 'background-primary'],
      ['border-focus', 'background-elevated'],
      ['file-tile-fg', 'file-tile'],
      ['file-pdf-fg', 'file-pdf'],
    ] as const

    for (const [fg, bg] of uiPairs) {
      const value = Number(ratio(tokens[fg], tokens[bg]))
      if (value < 3) {
        failures.push({
          theme,
          kind: 'ui',
          pair: `${fg} on ${bg}`,
          ratio: value.toFixed(2),
          required: 3,
        })
      }
    }

    const actionTextPairs = [
      ['action-primary-fg', 'action-primary-bg'],
      ['action-danger-fg', 'action-danger-bg'],
    ] as const
    for (const [fg, bg] of actionTextPairs) {
      const value = Number(ratio(tokens[fg], tokens[bg]))
      if (value < 4.5) {
        failures.push({
          theme,
          kind: 'text',
          pair: `${fg} on ${bg}`,
          ratio: value.toFixed(2),
          required: 4.5,
        })
      }
    }

    // StatBand introduces new token pairs on the band surface (background-secondary):
    // the value text colors driven by `state`, plus the muted value. All must clear AA.
    const statBandTextPairs = [
      ['text-primary', 'background-secondary'],
      ['text-tertiary', 'background-secondary'],
      ['state-warning-fg', 'background-secondary'],
      ['state-danger-fg', 'background-secondary'],
      ['state-success-fg', 'background-secondary'],
      ['state-info-fg', 'background-secondary'],
    ] as const
    for (const [fg, bg] of statBandTextPairs) {
      const value = Number(ratio(tokens[fg], tokens[bg]))
      if (value < 4.5) {
        failures.push({
          theme,
          kind: 'text',
          pair: `${fg} on ${bg}`,
          ratio: value.toFixed(2),
          required: 4.5,
        })
      }
    }

    // Chips, alerts, inverse surfaces and crayon / accent inks used as text.
    const chipTextPairs = [
      ['text-secondary', 'background-tertiary'],
      ['text-inverted', 'background-inverse'],
      ['state-success-fg', 'state-success-bg'],
      ['state-warning-fg', 'state-warning-bg'],
      ['state-danger-fg', 'state-danger-bg'],
      ['state-info-fg', 'state-info-bg'],
      ...(['teal', 'orange', 'violet', 'gold', 'blue', 'red'] as const).flatMap((hue) => [
        [`crayon-${hue}-ink`, `crayon-${hue}-soft`],
        [`crayon-${hue}-ink`, 'background-secondary'],
      ]),
      ['accent-academics-text', 'background-secondary'],
      ['accent-finance-text', 'background-secondary'],
      ['accent-attendance-text', 'background-secondary'],
      ['accent-enrollment-text', 'background-secondary'],
      ['accent-coral-text', 'background-secondary'],
      ['accent-reports-text', 'background-secondary'],
    ]
    for (const [fg, bg] of chipTextPairs) {
      const value = Number(ratio(tokens[fg], tokens[bg]))
      if (value < 4.5) {
        failures.push({
          theme,
          kind: 'text',
          pair: `${fg} on ${bg}`,
          ratio: value.toFixed(2),
          required: 4.5,
        })
      }
    }

    // StatBand `live` accent (border-focus) used as a UI element on the band surface;
    // the focus ring must also hold on the canvas and on inset surfaces.
    const statBandUiPairs = [
      ['border-focus', 'background-secondary'],
      ['border-focus', 'background-primary'],
      ['border-focus', 'background-tertiary'],
      ['border-primary', 'background-secondary'],
    ] as const
    for (const [fg, bg] of statBandUiPairs) {
      const value = Number(ratio(tokens[fg], tokens[bg]))
      if (value < 3) {
        failures.push({
          theme,
          kind: 'ui',
          pair: `${fg} on ${bg}`,
          ratio: value.toFixed(2),
          required: 3,
        })
      }
    }
  }

  return failures
}

describe('design token contrast baseline', () => {
  it('has no WCAG failures in the supported semantic token matrix', () => {
    expect(collectSupportedMatrixFailures()).toEqual([])
  })

  it('keeps border tokens fully defined in both themes', () => {
    expect(Object.keys(rootTokens).filter((token) => token.startsWith('border-') && !(token in darkOverrides))).toEqual([
    ])
  })

  it('defines the semantic token taxonomy in both themes', () => {
    const requiredAliases = [
      'background-primary',
      'background-secondary',
      'background-tertiary',
      'background-elevated',
      'text-muted',
      'text-disabled',
      'text-on-accent',
      'border-subtle',
      'border-default',
      'border-strong',
      'border-focus',
      'action-primary-bg',
      'action-primary-fg',
      'action-danger-bg',
      'action-danger-fg',
      'state-success-bg',
      'state-success-fg',
      'state-warning-bg',
      'state-warning-fg',
      'state-danger-bg',
      'state-danger-fg',
      'state-info-bg',
      'state-info-fg',
    ]

    for (const token of requiredAliases) {
      expect(rootTokens[token], `missing light ${token}`).toBeDefined()
      expect(themes.dark[token], `missing dark ${token}`).toBeDefined()
    }
  })

  it('gives every crayon hue a soft, crayon and ink value of its own in dark', () => {
    const hues = ['teal', 'orange', 'violet', 'gold', 'blue', 'red']
    for (const hue of hues) {
      for (const part of [`crayon-${hue}-soft`, `crayon-${hue}`, `crayon-${hue}-ink`]) {
        expect(rootTokens[part], `missing light ${part}`).toBeDefined()
        expect(darkOverrides[part], `missing dark ${part}`).toBeDefined()
      }
    }
  })
})
