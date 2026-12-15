/**
 * WCAG AA contrast gate for the color tokens (#711 HIG Color).
 *
 * Reads base.css directly, resolves `var(--x)` references inside :root and
 * .dark, and asserts every text-on-surface pairing the app relies on is at
 * least 4.5:1 in BOTH themes. A token edit that breaks AA fails here.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const CSS = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../base.css'), 'utf8')

function block(selector: string): Record<string, string> {
  const start = CSS.search(new RegExp(`^${selector.replace('.', '\\.')}\\s*\\{`, 'm'))
  if (start < 0) throw new Error(`no ${selector} block in base.css`)
  const body = CSS.slice(CSS.indexOf('{', start) + 1, CSS.indexOf('\n}', start))
  const vars: Record<string, string> = {}
  for (const [, name, value] of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) vars[name] = value.trim()
  return vars
}

const ROOT = block(':root')
const THEMES = { light: ROOT, dark: { ...ROOT, ...block('.dark') } }

function rgb(theme: Record<string, string>, token: string, seen: string[] = []): [number, number, number] {
  const raw = theme[token]
  if (raw === undefined) throw new Error(`--${token} is not defined`)
  const ref = raw.match(/^var\(--([\w-]+)\)$/)
  if (ref) {
    if (seen.includes(ref[1])) throw new Error(`cycle at --${token}`)
    return rgb(theme, ref[1], [...seen, token])
  }
  const parts = raw.split(/\s+/).map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) throw new Error(`--${token} is not an RGB triplet: ${raw}`)
  return parts as [number, number, number]
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const PAIRS: [fg: string, bg: string][] = [
  ['text-primary', 'background-primary'],
  ['text-primary', 'background-secondary'],
  ['text-secondary', 'background-primary'],
  ['text-secondary', 'background-secondary'],
  ['text-tertiary', 'background-secondary'],
  ['tint', 'background-primary'],
  ['tint', 'background-secondary'],
  ['tint-ink', 'tint-soft'],
  ['on-tint', 'tint'],
  ['action-primary-fg', 'action-primary-bg'],
  ['state-success-fg', 'state-success-bg'],
  ['state-success-fg', 'background-secondary'],
  ['state-warning-fg', 'state-warning-bg'],
  ['state-warning-fg', 'background-secondary'],
  ['state-danger-fg', 'state-danger-bg'],
  ['state-danger-fg', 'background-secondary'],
  ['state-info-fg', 'state-info-bg'],
  // HIG primitives (#717 PR-A): group headers/footers on the page, pressed rows,
  // the search field and the neutral segment, selected rows on cells.
  ['text-tertiary', 'background-primary'],
  ['text-tertiary', 'background-tertiary'],
  ['text-secondary', 'background-tertiary'],
  ['text-primary', 'background-tertiary'],
  ['tint-ink', 'background-secondary'],
  // Segmented control (L-13): the selected label on its segment, the others on the track.
  ['text-primary', 'segment-selected'],
  ['text-secondary', 'segment-track'],
  // Today card: text and the white action on both ends of the gradient.
  ['today-ink', 'today-from'],
  ['today-ink', 'today-to'],
  ['today-muted', 'today-from'],
  ['today-muted', 'today-to'],
  // Colour by role (#717 F0b, color-tokens.json): area text on area fills, text on marks.
  ['area-academics-ink', 'area-academics-soft'],
  ['area-finance-ink', 'area-finance-soft'],
  ['area-people-ink', 'area-people-soft'],
  ['on-state-warning-mark', 'state-warning-mark'],
  ['on-state-danger-mark', 'state-danger-mark'],
  // Phone experience (#756 §3.1): the active dock pill and filter chips, and every
  // crayon's ink on its soft fill (Today cards, the account sheet's groups).
  ['tint-ink', 'tint-soft'],
  ['crayon-teal-ink', 'crayon-teal-soft'],
  ['crayon-orange-ink', 'crayon-orange-soft'],
  ['crayon-violet-ink', 'crayon-violet-soft'],
  ['crayon-gold-ink', 'crayon-gold-soft'],
  ['crayon-blue-ink', 'crayon-blue-soft'],
  ['crayon-red-ink', 'crayon-red-soft'],
  // Calendar marks (SET-A5): the day number on each mark's fill; a short day's
  // number also sits on the cell, above the amber half.
  ['cal-exam-fg', 'cal-exam-bg'],
  ['cal-test-fg', 'cal-test-bg'],
  ['cal-holiday-fg', 'cal-holiday-bg'],
  ['cal-vacation-fg', 'cal-vacation-bg'],
  ['cal-staff-fg', 'cal-staff-bg'],
  ['cal-short-fg', 'cal-short'],
  ['cal-short-fg', 'background-secondary'],
]

/** Marks (dots, bars, rings, lines) sit on cells: WCAG 1.4.11 non-text contrast there. */
const MARKS = [
  'state-success-mark',
  'state-warning-mark',
  'state-danger-mark',
  'state-neutral-mark',
  'area-academics-mark',
  'area-finance-mark',
  'area-people-mark',
  'chart-cat-1',
  'chart-cat-2',
  'chart-cat-3',
  'chart-cat-4',
  'chart-cat-5',
  'chart-cat-6',
  'cal-event',
]

describe.each(Object.entries(THEMES))('color tokens — %s theme', (_name, theme) => {
  it.each(PAIRS)('--%s on --%s meets WCAG AA (≥ 4.5:1)', (fg, bg) => {
    expect(contrast(rgb(theme, fg), rgb(theme, bg))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(MARKS)('--%s on the cell meets non-text contrast (≥ 3:1)', (mark) => {
    expect(contrast(rgb(theme, mark), rgb(theme, 'background-secondary'))).toBeGreaterThanOrEqual(3)
  })

  it.each(['area-academics-tile', 'area-finance-tile', 'area-people-tile'])('a white icon on --%s meets non-text contrast (≥ 3:1)', (tile) => {
    expect(contrast([255, 255, 255], rgb(theme, tile))).toBeGreaterThanOrEqual(3)
  })

  it('white badge text on --badge-bg meets WCAG AA (≥ 4.5:1)', () => {
    expect(contrast([255, 255, 255], rgb(theme, 'badge-bg'))).toBeGreaterThanOrEqual(4.5)
  })

  it('defines the glass material, its edge and the floating shadow', () => {
    for (const token of ['material-glass', 'material-glass-edge']) expect(theme[token]).toMatch(/^rgba\(/)
    expect(theme['shadow-float']).toMatch(/rgba\(/)
  })

  it('defines the level and sequential chart scales', () => {
    for (const token of ['separator', 'track', 'level-1', 'level-2', 'level-3', 'level-4', 'chart-seq-1', 'chart-seq-2', 'chart-seq-3', 'chart-seq-4', 'chart-seq-5']) {
      expect(() => rgb(theme, token)).not.toThrow()
    }
  })

  it('draws the selected segment lighter than its track (HIG segmented control, L-13)', () => {
    expect(luminance(rgb(theme, 'segment-selected'))).toBeGreaterThan(luminance(rgb(theme, 'segment-track')))
  })

  it('keeps info chips neutral, not tinted (K-6)', () => {
    expect(rgb(theme, 'state-info-bg')).toEqual(rgb(theme, 'background-tertiary'))
    expect(rgb(theme, 'state-info-fg')).not.toEqual(rgb(theme, 'tint-ink'))
  })

  it('keeps the brand tint apart from every status colour', () => {
    const tint = rgb(theme, 'tint').join()
    for (const status of ['state-success-fg', 'state-warning-fg', 'state-danger-fg', 'state-success-border', 'state-warning-border']) {
      expect(rgb(theme, status).join(), `--${status} must not reuse the tint`).not.toBe(tint)
    }
  })
})

describe('approved area values (#717 decision 12, dark amended by landing v3.1)', () => {
  it('Academics #5C39A9, Finance #3F80D8, People #AB4B90 on tiles in both themes and as the light area colour', () => {
    for (const theme of [THEMES.light, THEMES.dark]) {
      expect(rgb(theme, 'area-academics-tile')).toEqual([0x5c, 0x39, 0xa9])
      expect(rgb(theme, 'area-finance-tile')).toEqual([0x3f, 0x80, 0xd8])
      expect(rgb(theme, 'area-people-tile')).toEqual([0xab, 0x4b, 0x90])
    }
    expect(rgb(THEMES.light, 'area-academics')).toEqual([0x5c, 0x39, 0xa9])
    expect(rgb(THEMES.light, 'area-finance')).toEqual([0x3f, 0x80, 0xd8])
    expect(rgb(THEMES.light, 'area-people')).toEqual([0xab, 0x4b, 0x90])
  })
})

describe('approved calendar marks (SET-A5)', () => {
  it('holiday coral, vacation sky, short-day amber and event green in the light theme', () => {
    expect(rgb(THEMES.light, 'cal-holiday-bg')).toEqual([0xfd, 0xdd, 0xd3])
    expect(rgb(THEMES.light, 'cal-holiday-fg')).toEqual([0xa0, 0x36, 0x1a])
    expect(rgb(THEMES.light, 'cal-vacation-bg')).toEqual([0xd8, 0xe9, 0xfa])
    expect(rgb(THEMES.light, 'cal-vacation-fg')).toEqual([0x1f, 0x4e, 0x7a])
    expect(rgb(THEMES.light, 'cal-short')).toEqual([0xfb, 0xd5, 0x8a])
    expect(rgb(THEMES.light, 'cal-event')).toEqual([0x1f, 0x8a, 0x4c])
  })
})

describe('approved tint values (#711)', () => {
  it('light #2B6F7A, dark #5FB0B5', () => {
    expect(rgb(THEMES.light, 'tint')).toEqual([0x2b, 0x6f, 0x7a])
    expect(rgb(THEMES.dark, 'tint')).toEqual([0x5f, 0xb0, 0xb5])
  })
})

describe('phone experience tokens (#756 §3.1)', () => {
  it('glass is the boards’ material in each theme', () => {
    expect(THEMES.light['material-glass']).toBe('rgba(255, 255, 255, 0.66)')
    expect(THEMES.dark['material-glass']).toBe('rgba(30, 43, 40, 0.62)')
    expect(THEMES.light['material-glass-edge']).toBe('rgba(29, 53, 51, 0.12)')
    expect(THEMES.dark['material-glass-edge']).toBe('rgba(228, 237, 232, 0.12)')
  })

  it('the light badge is #B4443F; the lead card gradient is one value for both themes', () => {
    expect(rgb(THEMES.light, 'badge-bg')).toEqual([0xb4, 0x44, 0x3f])
    expect(ROOT['brand-gradient']).toBe('linear-gradient(140deg, #24626c 0%, #2b6f7a 45%, #398187 100%)')
    expect(block('.dark')['brand-gradient']).toBeUndefined()
  })

  it('white text on the lead card is at 4.5:1 at every stop of its gradient, so anywhere along it (spec §9)', () => {
    const stops = [...ROOT['brand-gradient'].matchAll(/#([0-9a-f]{6})/gi)].map(([, hex]) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number])
    expect(stops).toHaveLength(3)
    for (const stop of stops) expect(contrast(rgb(THEMES.light, 'text-on-accent'), stop)).toBeGreaterThanOrEqual(4.5)
  })

  it('the brand card button ink is #1F5A63 in both themes, defined once, at ≥ 4.5:1 on its white button (owner, #758)', () => {
    expect(rgb(THEMES.light, 'brand-ink')).toEqual([0x1f, 0x5a, 0x63])
    expect(block('.dark')['brand-ink']).toBeUndefined()
    for (const theme of [THEMES.light, THEMES.dark]) {
      expect(contrast(rgb(theme, 'brand-ink'), rgb(theme, 'text-on-accent'))).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('the dark badge is #CA4D46, the closest shade to the board that keeps white text at 4.5:1 (owner, #758)', () => {
    expect(rgb(THEMES.dark, 'badge-bg')).toEqual([0xca, 0x4d, 0x46])
    expect(contrast([255, 255, 255], rgb(THEMES.dark, 'badge-bg'))).toBeGreaterThanOrEqual(4.5)
  })
})
