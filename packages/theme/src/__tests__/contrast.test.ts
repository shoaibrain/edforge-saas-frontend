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
  // Today card: text and the white action on both ends of the gradient.
  ['today-ink', 'today-from'],
  ['today-ink', 'today-to'],
  ['today-muted', 'today-from'],
  ['today-muted', 'today-to'],
]

describe.each(Object.entries(THEMES))('color tokens — %s theme', (_name, theme) => {
  it.each(PAIRS)('--%s on --%s meets WCAG AA (≥ 4.5:1)', (fg, bg) => {
    expect(contrast(rgb(theme, fg), rgb(theme, bg))).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps the brand tint apart from every status colour', () => {
    const tint = rgb(theme, 'tint').join()
    for (const status of ['state-success-fg', 'state-warning-fg', 'state-danger-fg', 'state-success-border', 'state-warning-border']) {
      expect(rgb(theme, status).join(), `--${status} must not reuse the tint`).not.toBe(tint)
    }
  })
})

describe('approved tint values (#711)', () => {
  it('light #2B6F7A, dark #5FB0B5', () => {
    expect(rgb(THEMES.light, 'tint')).toEqual([0x2b, 0x6f, 0x7a])
    expect(rgb(THEMES.dark, 'tint')).toEqual([0x5f, 0xb0, 0xb5])
  })
})
