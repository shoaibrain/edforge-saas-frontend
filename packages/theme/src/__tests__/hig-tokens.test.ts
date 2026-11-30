/**
 * HIG theme contract (#717 PR-A): the bottom-inset token bars read, the shell
 * hook that zeroes it above the tab bar, and the Devanagari section headers.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const CSS = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../components.css'), 'utf8')
const squash = (s: string) => s.replace(/\s+/g, ' ')

describe('HIG theme contract', () => {
  it('gives bars the full safe-area inset unless the shell says its tab bar is visible', () => {
    expect(squash(CSS)).toContain(':root { /*')
    expect(CSS).toMatch(/--content-safe-bottom:\s*var\(--safe-bottom\)/)
    expect(squash(CSS)).toMatch(/\[data-tab-bar='visible'\] \{ --content-safe-bottom: 0px; \}/)
  })

  it('drops uppercase and tracking from section headers in Nepali', () => {
    const ne = squash(CSS).match(/html\[lang='ne'\] \.ef-hig-section-header \{([^}]*)\}/)
    expect(ne?.[1]).toContain('text-transform: none')
    expect(ne?.[1]).toContain('letter-spacing: 0')
  })
})
