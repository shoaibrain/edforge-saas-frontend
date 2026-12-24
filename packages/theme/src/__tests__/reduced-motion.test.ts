import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const BASE = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../base.css'), 'utf8').replace(/\s+/g, ' ')

describe('reduced motion (kit bundle.css)', () => {
  it('holds every transition and animation to 1ms, once, inside the base layer', () => {
    const layer = BASE.slice(BASE.indexOf('@layer base {'))
    expect(layer).toContain(
      '@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition-duration: 1ms !important; animation-duration: 1ms !important; animation-iteration-count: 1 !important; } }',
    )
  })
})
