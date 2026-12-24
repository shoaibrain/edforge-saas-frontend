/**
 * Appearance and contrast, saved on this device (FS-4, A-2, R-47): two
 * choices resolve to one of the four themes on <html data-theme>, follow the
 * device until the person chooses, and survive a reload.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveDataTheme, THEME_STORAGE_KEY, type Contrast, type Theme } from '../theme.store'

type Listener = () => void
let device = { dark: false, more: false }
const listeners = new Set<Listener>()

function stubMatchMedia() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    media: query,
    get matches() {
      return query === '(prefers-color-scheme: dark)' ? device.dark : query === '(prefers-contrast: more)' ? device.more : false
    },
    addEventListener: (_: string, fn: Listener) => listeners.add(fn),
    removeEventListener: (_: string, fn: Listener) => listeners.delete(fn),
  }))
}

/** A fresh module, as a reload: the store reads the device's storage again. */
async function load() {
  vi.resetModules()
  return (await import('../theme.store')).useThemeStore
}

const root = () => document.documentElement

beforeEach(() => {
  device = { dark: false, more: false }
  listeners.clear()
  localStorage.clear()
  stubMatchMedia()
})

afterEach(() => {
  vi.unstubAllGlobals()
  root().className = ''
  delete root().dataset.theme
  root().style.colorScheme = ''
})

describe('resolveDataTheme: the nine combinations', () => {
  const cases: Array<[Theme, Contrast, { dark: boolean; moreContrast: boolean }, string]> = [
    ['light', 'standard', { dark: true, moreContrast: true }, 'light'],
    ['light', 'more', { dark: true, moreContrast: false }, 'light-more-contrast'],
    ['light', 'system', { dark: true, moreContrast: true }, 'light-more-contrast'],
    ['dark', 'standard', { dark: false, moreContrast: true }, 'dark'],
    ['dark', 'more', { dark: false, moreContrast: false }, 'dark-more-contrast'],
    ['dark', 'system', { dark: false, moreContrast: false }, 'dark'],
    ['system', 'standard', { dark: true, moreContrast: true }, 'dark'],
    ['system', 'more', { dark: false, moreContrast: false }, 'light-more-contrast'],
    ['system', 'system', { dark: true, moreContrast: true }, 'dark-more-contrast'],
  ]
  it.each(cases)('%s + %s on a device %o draws %s', (theme, contrast, deviceAsks, expected) => {
    expect(resolveDataTheme(theme, contrast, deviceAsks)).toBe(expected)
  })
})

describe('the theme store', () => {
  it('starts on Automatic for both and follows the device', async () => {
    device = { dark: true, more: true }
    const store = await load()
    expect(store.getState()).toMatchObject({ theme: 'system', contrast: 'system' })
    store.getState().setTheme('system')
    expect(root().dataset.theme).toBe('dark-more-contrast')
    expect(root().classList.contains('dark')).toBe(true)
    expect(root().style.colorScheme).toBe('dark')
  })

  it('keeps .dark on both dark themes and off both light ones', async () => {
    const store = await load()
    store.getState().setTheme('dark')
    store.getState().setContrast('more')
    expect(root().dataset.theme).toBe('dark-more-contrast')
    expect(root().classList.contains('dark')).toBe(true)
    store.getState().setTheme('light')
    expect(root().dataset.theme).toBe('light-more-contrast')
    expect(root().classList.contains('dark')).toBe(false)
    expect(store.getState()).toMatchObject({ resolvedTheme: 'light', dataTheme: 'light-more-contrast' })
  })

  it('follows a change of the device’s contrast setting while Contrast is Automatic, and not after a choice', async () => {
    const store = await load()
    store.getState().setTheme('light')
    device.more = true
    listeners.forEach((fn) => fn())
    expect(root().dataset.theme).toBe('light-more-contrast')
    store.getState().setContrast('standard')
    device.more = false
    listeners.forEach((fn) => fn())
    device.more = true
    listeners.forEach((fn) => fn())
    expect(root().dataset.theme).toBe('light')
  })

  it('saves the three choices on this device, and a reload keeps them', async () => {
    const store = await load()
    store.getState().setTheme('dark')
    store.getState().setContrast('more')
    store.getState().setGlass('solid')
    expect(JSON.parse(localStorage.getItem(THEME_STORAGE_KEY)!)).toEqual({ state: { theme: 'dark', contrast: 'more', glass: 'solid' }, version: 2 })

    root().className = ''
    delete root().dataset.theme
    const reloaded = await load()
    expect(reloaded.getState()).toMatchObject({ theme: 'dark', contrast: 'more', glass: 'solid', dataTheme: 'dark-more-contrast' })
    expect(root().dataset.theme).toBe('dark-more-contrast')
    expect(root()).toHaveClass('ef-glass-solid')
  })

  it('keeps the appearance and contrast saved before glass existed, with glass on Clear', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ state: { theme: 'light', contrast: 'standard' }, version: 1 }))
    const store = await load()
    expect(store.getState()).toMatchObject({ theme: 'light', contrast: 'standard', glass: 'clear' })
    expect(root()).not.toHaveClass('ef-glass-tinted')
  })

  it('migrates the appearance saved before contrast existed, with contrast on Automatic', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ state: { theme: 'dark', resolvedTheme: 'dark' }, version: 0 }))
    device.more = true
    const store = await load()
    expect(store.getState()).toMatchObject({ theme: 'dark', contrast: 'system', dataTheme: 'dark-more-contrast' })
    expect(root().dataset.theme).toBe('dark-more-contrast')
  })
})
