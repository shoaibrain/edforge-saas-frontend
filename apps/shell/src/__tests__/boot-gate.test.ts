/**
 * L-12: a reload in dark mode paints dark from the first frame. boot-gate.js
 * runs in <head> before any app code and applies the stored appearance; the
 * index.html loader reads its colours from variables that `html.dark` swaps.
 */
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const HERE = dirname(fileURLToPath(import.meta.url))
const SCRIPT = readFileSync(resolve(HERE, '../../public/boot-gate.js'), 'utf8')
const INDEX = readFileSync(resolve(HERE, '../../index.html'), 'utf8')

function boot(theme: string | null, systemDark: boolean) {
  if (theme) localStorage.setItem('edforge-theme', JSON.stringify({ state: { theme }, version: 0 }))
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: systemDark && q === '(prefers-color-scheme: dark)', media: q }))
  new Function(SCRIPT)()
  return document.documentElement
}

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
  document.documentElement.className = ''
  document.documentElement.style.colorScheme = ''
})

describe('boot-gate.js — the stored appearance before first paint', () => {
  it('Dark applies the dark class and colour scheme', () => {
    const root = boot('dark', false)
    expect(root.classList.contains('dark')).toBe(true)
    expect(root.style.colorScheme).toBe('dark')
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

  it('the index.html loader takes its colours from variables that dark swaps', () => {
    expect(INDEX).toMatch(/html\.dark\{--ef-boot-bg:14 19 18;/)
    expect(INDEX).toMatch(/\.ef-boot\{[^}]*background:rgb\(var\(--ef-boot-bg\)\)/)
    expect(INDEX).not.toMatch(/#f2f4f3|#1d3533|#4e6663/)
  })
})
