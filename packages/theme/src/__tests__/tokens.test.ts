/**
 * One source for the tokens (FS-2, F-02): tokens.css is generated from the
 * design language's tokens.json and nobody edits the colours by hand.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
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

describe('Tailwind utilities read the role tokens where they are used', () => {
  /** The declarations Tailwind writes for these classes, compiled against tokens.css. */
  async function utilities(classes: string[]): Promise<string> {
    type Compile = (css: string) => Promise<{ build: (c: string[]) => string }>
    const mod = (await import('tailwindcss')) as unknown as { compile?: Compile; default?: { compile: Compile } }
    const compile = (mod.compile ?? mod.default?.compile) as Compile
    const compiler = await compile(`${CSS}\n@tailwind utilities;`)
    return compiler.build(classes)
  }

  /** Custom properties on an element inside `selector`, under a light <html>. */
  function subtree(selector: string): Record<string, string> {
    const blocks = parseBlocks(CSS) as { selectors: string[]; vars: Record<string, string> }[]
    return Object.assign({}, RESOLVED.light, ...blocks.filter((b) => b.selectors.includes(selector)).map((b) => b.vars))
  }

  /** `rgb(var(--x))` resolved against an element's custom properties. */
  const resolve = (value: string, vars: Record<string, string>) => value.replace(/var\(--([\w-]+)\)/g, (_, name: string) => vars[name] ?? `<unset --${name}>`)

  it('emits colours and shadows inline, with no :root-bound --color-* indirection', async () => {
    const css = await utilities(['text-text-primary', 'bg-background-tertiary', 'shadow-float'])
    expect(css).toMatch(/\.text-text-primary \{\s*color: rgb\(var\(--text-primary\)\);/)
    expect(css).toMatch(/\.bg-background-tertiary \{\s*background-color: rgb\(var\(--background-tertiary\)\);/)
    expect(css).toMatch(/\.shadow-float \{\s*--tw-shadow: var\(--shadow-float\);/)
    expect(css).not.toMatch(/var\(--color-/)
  })

  it.each([
    ['.ef-look-dark', 'dark'],
    ['[data-theme="dark-more-contrast"]', 'dark-more-contrast'],
  ])('text-text-primary inside %s takes that subtree’s value under a light root', async (selector, theme) => {
    const css = await utilities(['text-text-primary'])
    const value = /\.text-text-primary \{\s*color: ([^;]+);/.exec(css)?.[1] ?? ''
    expect(resolve(value, subtree(selector))).toBe(`rgb(${RESOLVED[theme]['text-primary']})`)
    expect(RESOLVED[theme]['text-primary']).not.toBe(RESOLVED.light['text-primary'])
  })
})

describe('hand-kept dark values follow every way a dark theme is applied', () => {
  const DARK_SELECTORS = ['.dark', '[data-theme="dark"]', '[data-theme="dark-more-contrast"]', '.ef-look-dark']
  const SRC = dirname(PATHS.base)

  it.each(['base.css', 'components.css'])('%s keys each .dark block to the dark [data-theme]s and .ef-look-dark too', (file) => {
    const blocks = parseBlocks(readFileSync(join(SRC, file), 'utf8')) as { selectors: string[] }[]
    const dark = blocks.filter((b) => b.selectors.includes('.dark'))
    expect(dark.length).toBeGreaterThan(0)
    for (const block of dark) expect(block.selectors).toEqual(expect.arrayContaining(DARK_SELECTORS))
  })

  it('the dark: variant matches the same selectors and their descendants', () => {
    const variant = /@custom-variant dark \(&:where\(([^;]*)\)\);/.exec(readFileSync(join(SRC, 'index.css'), 'utf8'))?.[1] ?? ''
    const parts = variant.split(',').map((s) => s.trim())
    for (const selector of DARK_SELECTORS) expect(parts).toEqual(expect.arrayContaining([selector, `${selector} *`]))
  })

  it('touch: is declared before phone:, so on a phone the phone: class wins for the same property', () => {
    const css = readFileSync(join(SRC, 'index.css'), 'utf8')
    const touch = css.indexOf('@custom-variant touch ')
    const phone = css.indexOf('@custom-variant phone ')
    expect(touch).toBeGreaterThan(-1)
    expect(touch).toBeLessThan(phone)
  })

  it('a dark-more-contrast theme set by [data-theme] alone gets the hand-kept dark values', () => {
    const base = parseBlocks(readFileSync(PATHS.base, 'utf8')) as { selectors: string[]; vars: Record<string, string> }[]
    const onlyAttr = Object.assign({}, ...base.filter((b) => b.selectors.some((s) => s === ':root' || s === '[data-theme="dark-more-contrast"]')).map((b) => b.vars))
    expect(onlyAttr['today-from']).toBe(RESOLVED.dark['today-from'])
    expect(onlyAttr['today-from']).not.toBe(RESOLVED.light['today-from'])
  })
})
