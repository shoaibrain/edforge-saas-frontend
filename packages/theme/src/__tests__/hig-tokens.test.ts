/**
 * HIG theme contract (#717 PR-A): the bottom-inset token bars read, the phone
 * dock's motion, and the Devanagari section headers.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const CSS = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../components.css'), 'utf8')
const squash = (s: string) => s.replace(/\s+/g, ' ')

describe('HIG theme contract', () => {
  it('gives bars the full safe-area inset, since the dock floats over the content', () => {
    expect(squash(CSS)).toContain(':root { /*')
    expect(CSS).toMatch(/--content-safe-bottom:\s*var\(--safe-bottom\)/)
    expect(CSS).not.toContain('data-tab-bar')
  })

  it('moves the dock with the spec timings and switches instantly under reduced motion (#756 §3.4)', () => {
    const css = squash(CSS)
    const rule = (name: string) => css.match(new RegExp(`\\.${name} \\{ transition: ([^;]*); \\}`))?.[1]
    expect(rule('ef-dock-tab')).toBe(
      'background-color 200ms ease, height 300ms ease, scale 280ms var(--ease-spring)',
    )
    expect(rule('ef-dock-label')).toBe('max-height 300ms ease, opacity 300ms ease')
    expect(rule('ef-dock-capsule')).toBe('transform 340ms cubic-bezier(0.2, 0.8, 0.2, 1)')
    expect(rule('ef-dock-account')).toBe('opacity 250ms ease, transform 300ms ease, scale 280ms var(--ease-spring)')
    expect(css).toContain('.ef-dock-capsule[data-condensed] { transform: translateY(4px); }')
    expect(css).toContain('.ef-dock-account[data-condensed] { opacity: 0; transform: scale(0.6); pointer-events: none; }')
    expect(css).toContain(
      '@media (prefers-reduced-motion: reduce) { .ef-dock-tab, .ef-dock-label, .ef-dock-capsule, .ef-dock-account { transition: none; } }',
    )
  })

  it('drops uppercase and tracking from section headers in Nepali', () => {
    const ne = squash(CSS).match(/html\[lang='ne'\] \.ef-hig-section-header \{([^}]*)\}/)
    expect(ne?.[1]).toContain('text-transform: none')
    expect(ne?.[1]).toContain('letter-spacing: 0')
  })

  it('frosted glass (sheets, menus) is the kit’s material, and the near-solid fallback without backdrop-filter or under reduced transparency (R-45)', () => {
    const css = squash(CSS)
    expect(css).toMatch(/\.ef-glass \{ background-color: var\(--glass-fallback\); box-shadow: var\(--glass-highlight\), var\(--shadow-float\); border: 0\.5px solid var\(--glass-edge\); \}/)
    const supported = css.match(/@supports \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\) \{ \.ef-glass \{([^}]*)\}/)
    expect(supported?.[1]).toContain('background-color: var(--glass-bg)')
    expect(supported?.[1]).toContain('backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate))')
    const reduced = css.match(/@media \(prefers-reduced-transparency: reduce\) \{ \.ef-glass \{([^}]*)\}/)
    expect(reduced?.[1]).toContain('background-color: var(--glass-fallback)')
    expect(reduced?.[1]).toContain('backdrop-filter: none')
    expect(CSS.indexOf('prefers-reduced-transparency')).toBeGreaterThan(CSS.indexOf('@supports ((backdrop-filter'))
  })

  it('the dock and bar buttons are clear glass from the tokens, whose fallbacks cover more contrast and reduced transparency (R-45)', () => {
    const css = squash(CSS)
    expect(css).toContain('.ef-glass-clear, .ef-glass-clear-control { background-color: var(--glass-clear-bg); -webkit-backdrop-filter: var(--glass-clear-filter); backdrop-filter: var(--glass-clear-filter); border: 0.5px solid var(--glass-edge); }')
    expect(css).toContain('.ef-glass-clear { box-shadow: var(--glass-clear-rim), var(--shadow-float); }')
    expect(css).toContain('.ef-lens { background-color: var(--glass-clear-on);')
    expect(css).toContain('.ef-press:active { scale: 0.92; }')
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.ef-press, \.ef-bar::before \{ transition: none; \} \.ef-press:active \{ scale: none; \} \}/)
  })

  it('bars have no band: a scroll edge rises with --edge, a stuck band joins it, and an opaque stuck head stops the fade (R-45)', () => {
    const css = squash(CSS)
    const edge = css.match(/\.ef-bar::before, \[data-ef-band\]::before \{([^}]*)\}/)?.[1] ?? ''
    expect(edge).toContain('background: var(--scroll-edge-bg)')
    expect(edge).toContain('backdrop-filter: var(--scroll-edge-filter)')
    expect(edge).toContain('opacity: var(--edge, 0)')
    expect(edge).toContain('mask-image: linear-gradient(to bottom, #000 calc(100% - 24px), transparent)')
    expect(css).toContain('[data-banded] .ef-bar::before { opacity: 0; transition: none; }')
    expect(css).toContain('[data-ef-band] { background: transparent !important; isolation: isolate; }')
    expect(css).toMatch(/\[data-edge-flat\] \.ef-bar::before, \[data-ef-band-flat\]::before, [^{]*\{ bottom: 0; -webkit-mask-image: none; mask-image: none; \}/)
  })

  it('list section headers read in sentence case in phone portrait only, with the phone-portrait query (#756 §3.2)', () => {
    const css = squash(CSS)
    const INDEX = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../index.css'), 'utf8')
    const portrait = squash(INDEX).match(/@custom-variant phone-portrait \{ @media ([^{]+) \{/)?.[1]
    expect(portrait).toBeTruthy()
    expect(css).toContain(`@media ${portrait} { .ef-hig-section-header { text-transform: none; letter-spacing: 0; } }`)
    expect(css).toMatch(/\.ef-hig-section-header \{ text-transform: uppercase; letter-spacing: 0\.04em; \}/)
  })
  it('drops every blur when the person asks for less transparency (S14-04)', () => {
    const block = squash(CSS).match(/@media \(prefers-reduced-transparency: reduce\) \{(.*?\} )\}/)?.[1] ?? ''
    expect(block).toContain(".glass, .overlay, [class*='backdrop-blur'] { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }")
    expect(block).toContain('.ef-glass { background-color: var(--glass-fallback); -webkit-backdrop-filter: none; backdrop-filter: none; }')
    expect(block).toContain('.glass { background-color: rgb(var(--background-secondary)); }')
  })
})
