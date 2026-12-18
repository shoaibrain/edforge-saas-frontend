/**
 * Anek titles (FS-3, T-1): the display face is self-hosted as small static
 * cuts, swaps in over Inter (a slow network shows Inter titles, never blank
 * ones), and the title and figure styles are the design language's.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { displayStyles, PATHS, readTokens } from '../token-themes.mjs'

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..')
const FONTS_CSS = readFileSync(join(SRC, 'fonts.css'), 'utf8')
const TOKENS_CSS = readFileSync(PATHS.css, 'utf8')
const BASE_CSS = readFileSync(PATHS.base, 'utf8')
const { json } = readTokens()

const faces = [...FONTS_CSS.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => ({
  family: /font-family:\s*'([^']+)'/.exec(body)?.[1],
  weight: Number(/font-weight:\s*(\d+)/.exec(body)?.[1]),
  display: /font-display:\s*(\w+)/.exec(body)?.[1],
  file: /url\('\.\/([^']+)'\)/.exec(body)?.[1] ?? '',
  range: /unicode-range:\s*([^;]+);/.exec(body)?.[1] ?? '',
}))
const kb = (file: string) => statSync(join(SRC, file)).size / 1024

describe('Anek faces', () => {
  it('declares two static cuts per script, 650 and 600, each its own woff2', () => {
    expect(faces.map((f) => `${f.family} ${f.weight}`).sort()).toEqual(['Anek Devanagari 600', 'Anek Devanagari 650', 'Anek Latin 600', 'Anek Latin 650'])
    for (const f of faces) {
      expect(f.file).toMatch(/^fonts\/anek-(latin|devanagari)-(650|600)\.woff2$/)
      expect(existsSync(join(SRC, f.file)), f.file).toBe(true)
    }
  })

  it('swaps in, so a slow network shows the Inter title first', () => {
    for (const f of faces) expect(f.display, f.file).toBe('swap')
    expect(json.type.families.display).toMatch(/^"Anek Latin", "Anek Devanagari", .*Inter/)
    expect(TOKENS_CSS).toContain(`--font-display: ${json.type.families.display};`)
  })

  it('splits the scripts by unicode-range, so the Devanagari cut loads only with a Nepali title', () => {
    for (const f of faces) {
      if (f.family === 'Anek Latin') expect(f.range).not.toMatch(/U\+09/)
      else expect(f.range).toMatch(/^U\+0900-097F/)
    }
  })

  it('keeps the font bytes small: Latin cuts under 20 KB, Devanagari under 96 KB', () => {
    for (const f of faces) expect(kb(f.file), f.file).toBeLessThan(f.family === 'Anek Latin' ? 20 : 96)
  })
})

describe('title and figure styles', () => {
  it('generates one utility per display style in tokens.json, in Anek at width 88', () => {
    const names = displayStyles(json).map((s: { name: string }) => s.name)
    expect(names).toEqual(['large-title', 'title-1', 'title-2', 'figure', 'figure-hero', 'title-ne'])
    for (const name of names) {
      const block = new RegExp(`@utility ${name} \\{[^]*?\\n\\}`).exec(TOKENS_CSS)?.[0] ?? ''
      expect(block, name).toContain('font-family: var(--font-display);')
      expect(block, name).toContain('font-variation-settings: "wdth" 88;')
    }
  })

  it('steps title-1 up to 30/36 from 1280px', () => {
    expect(TOKENS_CSS).toMatch(/@utility title-1 \{[^]*?@media \(min-width: 1280px\) \{\s*font-size: 30px;\s*line-height: 36px;/)
  })

  it('gives h1 the display face by default and leaves Fraunces out of the theme', () => {
    expect(BASE_CSS).toMatch(/h1 \{\s*font-family: var\(--font-display\);/)
    expect(BASE_CSS + TOKENS_CSS).not.toMatch(/font-family:[^;]*Fraunces/)
  })
})
