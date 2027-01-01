/**
 * Polish layer PL-4 (design language M-14, M-16).
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const read = (f: string) => readFileSync(resolve(here, '..', f), 'utf8').replace(/\s+/g, ' ')

describe('polish feel', () => {
  it('holds every skeleton still: animate-pulse resolves to no animation', () => {
    expect(read('base.css')).toMatch(/@theme \{[^}]*--animate-pulse: none;/)
    expect(read('v2-animations.css')).not.toContain('@keyframes v2-skeleton-pulse')
  })

  it('names a headline size, the kit\'s .hl: 16/24, so a heading that asks for it is not left at its element\'s size', () => {
    expect(read('base.css')).toMatch(/--text-phone-headline: 1rem;.*?--text-phone-headline--line-height: 1\.5rem;/)
  })

  it('lets a paragraph take the line of the text round it, and sets no tracking on a second heading', () => {
    const css = read('base.css').replace(/\/\*.*?\*\//g, '')
    const rule = (el: string) => new RegExp(` ${el} \\{([^}]*)\\}`).exec(css)?.[1] ?? ''
    expect(rule('p')).not.toBe('')
    expect(rule('p')).not.toContain('line-height')
    expect(rule('h2')).not.toContain('letter-spacing')
  })

  it('stands the chosen segment on --segment-selected', () => {
    expect(read('components.css')).toMatch(/\.ef-seg \[role="tab"\]\[aria-selected="true"\] \{ background: rgb\(var\(--segment-selected\)\)/)
  })
})
