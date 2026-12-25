import { describe, expect, it } from 'vitest'
import { isSearchShortcut } from '../global-search'

describe('isSearchShortcut', () => {
  const key = (k: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods })
  it('opens on ⌘K and Ctrl+K, even while typing', () => {
    expect(isSearchShortcut(key('k', { metaKey: true }), true)).toBe(true)
    expect(isSearchShortcut(key('K', { ctrlKey: true }), false)).toBe(true)
  })
  it('opens on "/" only when no field has focus', () => {
    expect(isSearchShortcut(key('/'), false)).toBe(true)
    expect(isSearchShortcut(key('/'), true)).toBe(false)
  })
  it('leaves other chords alone', () => {
    expect(isSearchShortcut(key('k'), false)).toBe(false)
    expect(isSearchShortcut(key('k', { metaKey: true, shiftKey: true }), false)).toBe(false)
  })
})
