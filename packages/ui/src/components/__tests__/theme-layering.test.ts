import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Element defaults in the theme must sit in `@layer base`. Outside a layer a
// rule like `p { color }` beats every Tailwind utility, so a red error line
// written as <p className="text-…danger"> would render grey.

const css = readFileSync(resolve(process.cwd(), 'packages/theme/src/base.css'), 'utf8')

/** Top-level selectors (outside any at-rule block), comments removed. */
function topLevelSelectors(source: string): string[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const selectors: string[] = []
  let depth = 0
  let buffer = ''
  for (const ch of text) {
    if (ch === '{') {
      if (depth === 0) selectors.push(buffer.trim())
      buffer = ''
      depth++
    } else if (ch === '}') {
      depth--
      buffer = ''
    } else if (depth === 0) {
      buffer += ch
    }
  }
  return selectors
}

describe('theme layering', () => {
  it('keeps element defaults out of the unlayered top level', () => {
    const element = /(^|[\s,>+~])(html|body|h[1-6]|p|a|button|summary|input|select|textarea)(?=$|[\s,:.[>+~])/
    const unlayered = topLevelSelectors(css).filter((s) => !s.startsWith('@') && element.test(s))
    expect(unlayered).toEqual([])
  })

  it('puts them in the base layer', () => {
    const base = css.slice(css.indexOf('@layer base {'))
    for (const tag of ['h1', 'h2', 'h3', 'p', 'body']) {
      expect(base).toMatch(new RegExp(`\\n\\s+${tag} \\{`))
    }
  })
})
