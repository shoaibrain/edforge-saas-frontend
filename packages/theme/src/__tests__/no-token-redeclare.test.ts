/**
 * tokens.css is the one place a design token gets its value. A theme file that
 * declares a token again for the whole page (`:root`, `html`, a theme selector)
 * silently re-tunes everything that uses it: icon-motion.css once set
 * --ease-out to its own curve, so every transition moved differently from the
 * design. Overrides scoped to a part or a mode class (glass levels, frost) are
 * how the kit works and stay allowed.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..')
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const TOKENS = new Set([...strip(readFileSync(join(SRC, 'tokens.css'), 'utf8')).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))
const PAGE_WIDE = /^(:root|html|\.dark|\[data-theme[^\]]*\]|:root\[[^\]]*\]|html\[[^\]]*\]|html\.dark|:root\.dark)$/

/** Each rule's selector list with the custom properties it declares directly, @media and @supports walked into. */
export function declarations(css: string): { selector: string; name: string }[] {
  const out: { selector: string; name: string }[] = []
  const stack: string[] = []
  let buf = ''
  for (const ch of strip(css)) {
    if (ch === '{') {
      stack.push(buf.trim())
      buf = ''
    } else if (ch === '}') {
      const selector = stack.pop() ?? ''
      for (const m of buf.matchAll(/(--[\w-]+)\s*:/g)) out.push({ selector, name: m[1] })
      buf = ''
    } else if (ch === ';' && stack.length) {
      const selector = stack[stack.length - 1]
      for (const m of buf.matchAll(/(--[\w-]+)\s*:/g)) out.push({ selector, name: m[1] })
      buf = ''
    } else buf += ch
  }
  return out
}

export function pageWideRedeclarations(css: string, tokens: ReadonlySet<string>): string[] {
  return declarations(css)
    .filter((d) => tokens.has(d.name) && !d.selector.startsWith('@') && d.selector.split(',').some((s) => PAGE_WIDE.test(s.trim())))
    .map((d) => `${d.name} in ${d.selector}`)
}

describe('no theme file redeclares a design token for the whole page', () => {
  const files = readdirSync(SRC).filter((f) => f.endsWith('.css') && f !== 'tokens.css')

  it.each(files)('%s', (file) => {
    expect(pageWideRedeclarations(readFileSync(join(SRC, file), 'utf8'), TOKENS)).toEqual([])
  })

  it('catches one, and leaves a scoped override alone', () => {
    const tokens = new Set(['--ease-out', '--glass-bg'])
    expect(pageWideRedeclarations(':root { --icon-dur: .5s; --ease-out: cubic-bezier(.22,.61,.36,1); }', tokens)).toEqual(['--ease-out in :root'])
    expect(pageWideRedeclarations('@media (min-width: 1px) { html, .x { --glass-bg: red } }', tokens)).toEqual(['--glass-bg in html, .x'])
    expect(pageWideRedeclarations('.ef-glass-tinted .ef-frost { --glass-bg: red }', tokens)).toEqual([])
  })
})
