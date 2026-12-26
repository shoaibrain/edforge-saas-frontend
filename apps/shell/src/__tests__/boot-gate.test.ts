/**
 * L-12, FS-4: a reload paints the stored theme from the first frame. boot-gate.js
 * runs in <head> before any app code and applies the stored appearance and
 * contrast as one of the four data-theme values; the index.html loader reads
 * its colours from variables that `html.dark` swaps.
 */
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const HERE = dirname(fileURLToPath(import.meta.url))
const SCRIPT = readFileSync(resolve(HERE, '../../public/boot-gate.js'), 'utf8')
const INDEX = readFileSync(resolve(HERE, '../../index.html'), 'utf8')

function boot(theme: string | null, systemDark: boolean, { contrast, systemMore = false }: { contrast?: string; systemMore?: boolean } = {}) {
  if (theme) localStorage.setItem('edforge-theme', JSON.stringify({ state: { theme, ...(contrast ? { contrast } : {}) }, version: contrast ? 1 : 0 }))
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: (systemDark && q === '(prefers-color-scheme: dark)') || (systemMore && q === '(prefers-contrast: more)'),
    media: q,
  }))
  new Function(SCRIPT)()
  return document.documentElement
}

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
  document.documentElement.className = ''
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.style.colorScheme = ''
})

describe('boot-gate.js — the stored appearance before first paint', () => {
  it('Dark applies the dark class and colour scheme', () => {
    const root = boot('dark', false)
    expect(root.classList.contains('dark')).toBe(true)
    expect(root.style.colorScheme).toBe('dark')
  })

  it('paints the installed app’s status bar with the ground of the appearance', () => {
    document.head.innerHTML = '<meta name="theme-color" content="">'
    const bar = () => document.querySelector('meta[name="theme-color"]')!.getAttribute('content')
    boot('dark', false)
    expect(bar()).toBe('#131210')
    boot('light', true)
    expect(bar()).toBe('#f2efe9')
    document.head.innerHTML = ''
  })

  it('Light stays light even when the device is dark', () => {
    const root = boot('light', true)
    expect(root.classList.contains('dark')).toBe(false)
    expect(root.style.colorScheme).toBe('light')
  })

  it('This device (and nothing stored) follows prefers-color-scheme', () => {
    expect(boot('system', true).classList.contains('dark')).toBe(true)
    document.documentElement.className = ''
    localStorage.clear()
    expect(boot(null, true).classList.contains('dark')).toBe(true)
    document.documentElement.className = ''
    expect(boot(null, false).classList.contains('dark')).toBe(false)
  })

  it('applies the stored contrast as one of the four themes, dark class kept on dark', () => {
    const root = boot('dark', false, { contrast: 'more' })
    expect(root.dataset.theme).toBe('dark-more-contrast')
    expect(root.classList.contains('dark')).toBe(true)
    document.documentElement.removeAttribute('data-theme')
    localStorage.clear()
    expect(boot('light', true, { contrast: 'standard', systemMore: true }).dataset.theme).toBe('light')
  })

  it('applies the stored glass as its root class; Clear adds none', () => {
    localStorage.setItem('edforge-theme', JSON.stringify({ state: { theme: 'light', contrast: 'standard', glass: 'tinted' }, version: 2 }))
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q }))
    new Function(SCRIPT)()
    expect(document.documentElement).toHaveClass('ef-glass-tinted')
    document.documentElement.className = ''
    expect(boot('light', false, { contrast: 'standard' }).className).not.toMatch(/ef-glass/)
  })

  it('Automatic contrast (and nothing stored) follows prefers-contrast', () => {
    expect(boot('light', false, { contrast: 'system', systemMore: true }).dataset.theme).toBe('light-more-contrast')
    localStorage.clear()
    expect(boot(null, true, { systemMore: true }).dataset.theme).toBe('dark-more-contrast')
    localStorage.clear()
    expect(boot('light', false).dataset.theme).toBe('light')
  })

  it('the index.html loader takes its colours from variables that dark swaps', () => {
    expect(INDEX).toMatch(/html\.dark\{--ef-boot-bg:19 18 16;/)
    expect(INDEX).toMatch(/\.ef-boot\{[^}]*background:rgb\(var\(--ef-boot-bg\)\)/)
    expect(INDEX).not.toMatch(/#f2f4f3|#1d3533|#4e6663/)
  })
})
