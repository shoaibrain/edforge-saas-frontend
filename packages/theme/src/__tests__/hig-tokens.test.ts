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

  it('moves the dock with the kit timings (DK-4, ds shell.css) and switches instantly under reduced motion', () => {
    const css = squash(CSS)
    expect(css).toMatch(/\.ef-dock \{[^}]*transition: transform var\(--duration-slow\) var\(--ease-sheet\);/)
    expect(css).toContain('.ef-dock[data-condensed] { transform: translateY(6px); }')
    expect(css).toContain('.ef-dock-tab:active, .ef-dock-circ:active { scale: 0.92; }')
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.ef-dock, \.ef-dock \*, \.ef-dock-tab::before \{ transition: none !important; \}/)
  })

  it('hides the other tabs’ lens by opacity alone, as the design does', () => {
    const lens = CSS.slice(CSS.indexOf('.ef-dock-tab::before {'), CSS.indexOf('.ef-dock-tab > .ef-dg'))
    expect(lens).toContain('opacity: 0;')
    expect(lens).not.toContain('visibility')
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

  it('glass levels (A-15): tinted raises the panes and gives way to Reduce Transparency, solid is opaque', () => {
    const css = squash(CSS)
    const tinted = css.match(/\.ef-glass-tinted, \.ef-glass-tinted \.ef-look-light, \.ef-glass-tinted \.ef-look-dark \{([^}]*)\}/)?.[1] ?? ''
    expect(tinted).toContain('--glass-clear-bg: color-mix(in srgb, rgb(var(--background-secondary)) 78%, transparent)')
    expect(tinted).toContain('--glass-clear-filter: blur(20px) saturate(140%)')
    expect(tinted).toContain('--glass-bg: color-mix(in srgb, rgb(var(--background-elevated)) 90%, transparent)')
    expect(css).toMatch(/@media \(prefers-reduced-transparency: reduce\) \{ \.ef-glass-tinted, \.ef-glass-tinted \.ef-look-light, \.ef-glass-tinted \.ef-look-dark, \.ef-glass-tinted \.ef-frost \{ --glass-clear-bg: var\(--glass-fallback\); --glass-clear-filter: none;/)
    const solid = css.match(/\.ef-glass-solid, \.ef-glass-solid \.ef-look-light, \.ef-glass-solid \.ef-look-dark \{([^}]*)\}/)?.[1] ?? ''
    expect(solid).toContain('--glass-clear-bg: rgb(var(--background-elevated))')
    expect(solid).toContain('--glass-clear-filter: none')
    expect(solid).toContain('--scroll-edge-filter: none')
    expect(css).toContain('.ef-glass-solid .ef-glass { background: rgb(var(--background-elevated)); -webkit-backdrop-filter: none; backdrop-filter: none; }')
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

  it('section headers are the group-header style: 13/18, secondary ink, sentence case in every language and width (DL T-2, F-10)', () => {
    const css = squash(CSS)
    const rule = css.match(/\.ef-hig-section-header \{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toContain('font-size: var(--text-phone-footnote)')
    expect(rule).toContain('line-height: 1.125rem')
    expect(rule).toContain('color: rgb(var(--text-secondary))')
    expect(css).not.toMatch(/\.ef-hig-section-header \{[^}]*text-transform/)
    expect(css).not.toMatch(/\.ef-hig-section-header \{[^}]*letter-spacing/)
  })
  it('drops every blur when the person asks for less transparency (S14-04)', () => {
    const block = squash(CSS).match(/@media \(prefers-reduced-transparency: reduce\) \{(.*?\} )\}/)?.[1] ?? ''
    expect(block).toContain(".glass, .overlay, [class*='backdrop-blur'] { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }")
    expect(block).toContain('.ef-glass { background-color: var(--glass-fallback); -webkit-backdrop-filter: none; backdrop-filter: none; }')
    expect(block).toContain('.glass { background-color: rgb(var(--background-secondary)); }')
  })
})
