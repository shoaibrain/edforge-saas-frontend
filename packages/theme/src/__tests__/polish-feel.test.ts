/**
 * Polish layer PL-2 and PL-4 (design language M-5, M-14, M-16).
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

  it('presses buttons to 0.96 at the spring and drops the scale under Reduce Motion', () => {
    const css = read('components.css')
    expect(css).toContain('scale var(--duration-fast) var(--ease-spring)')
    expect(css).toMatch(/\.ef-btn:active:not\([^)]*\) \{ scale: 0\.96; \}/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.ef-btn:active:not\([^)]*\) \{ scale: none; \} \}/)
  })
})
