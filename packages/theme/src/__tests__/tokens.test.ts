/**
 * One source for the tokens (FS-2, F-02): tokens.css is generated from the
 * design language's tokens.json and nobody edits the colours by hand.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { hexToTriplet, parseBlocks, PATHS, readSource, readTokens, renderTokensCss, resolveThemes, THEMES } from '../token-themes.mjs'

const { json } = readTokens()
const CSS = readFileSync(PATHS.css, 'utf8')
const RESOLVED = resolveThemes() as Record<string, Record<string, string>>
const COLOURS = json.color.tokens as { name: string; value: Record<string, string> }[]

describe('generated tokens.css', () => {
  it('is exactly what the generator writes from tokens.json', () => {
    expect(CSS).toBe(renderTokensCss(json, readSource()))
  })

  it('carries the copy of tokens.json that source.json stamps', () => {
    const sha = createHash('sha256').update(readFileSync(PATHS.json, 'utf8')).digest('hex')
    expect(readSource().sha256).toBe(sha)
  })

  it.each(THEMES)('gives every colour its JSON value as a triplet in the %s theme', (theme) => {
    for (const token of COLOURS) {
      expect(RESOLVED[theme][token.name], `--${token.name}`).toBe(hexToTriplet(token.value[theme]))
    }
  })

  it('draws the warm paper ground (C-0)', () => {
    expect(RESOLVED.light['background-primary']).toBe('242 239 233')
    expect(RESOLVED.dark['background-primary']).toBe('19 18 16')
    expect(RESOLVED.light['text-primary']).toBe('36 33 29')
  })

  it('keeps .dark as an alias of the dark theme', () => {
    const dark = parseBlocks(CSS).find((b: { selectors: string[] }) => b.selectors.includes('.dark'))
    expect(dark?.selectors).toEqual(['.dark', '[data-theme="dark"]', '.ef-look-dark'])
  })

  it('base.css redefines none of the generated tokens', () => {
    const generated = new Set(parseBlocks(CSS).flatMap((b: { vars: Record<string, string> }) => Object.keys(b.vars)))
    const base = parseBlocks(readFileSync(PATHS.base, 'utf8')).flatMap((b: { vars: Record<string, string> }) => Object.keys(b.vars))
    expect(base.filter((name: string) => generated.has(name))).toEqual([])
  })

  it('keeps Tailwind’s own rounded-xs…lg while var(--radius-*) reads the design radii', () => {
    expect(CSS).toMatch(/:root \{[^}]*--radius-md: 12px;/)
    expect(CSS).toMatch(/@theme inline \{[^}]*--radius-md: 0\.375rem;/)
  })
})
