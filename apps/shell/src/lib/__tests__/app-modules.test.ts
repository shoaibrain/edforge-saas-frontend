import { describe, expect, it, vi } from 'vitest'

vi.mock('@edforge/academics/module', () => ({ default: () => null }))
vi.mock('@edforge/people/module', () => ({ default: () => null }))
vi.mock('@edforge/finance/module', () => ({ default: () => null }))

import { loadAppModule, shouldPreloadOnIdle } from '../app-modules'

describe('shouldPreloadOnIdle (#711 §9 bandwidth budget)', () => {
  it.each([
    [false, undefined, true],
    [false, { effectiveType: '4g' }, true],
    [true, { effectiveType: '4g' }, false],
    [false, { saveData: true, effectiveType: '4g' }, false],
    [false, { effectiveType: '3g' }, false],
    [false, { effectiveType: '2g' }, false],
    [false, { effectiveType: 'slow-2g' }, false],
  ])('phone=%s connection=%j → %s', (isPhone, connection, expected) => {
    expect(shouldPreloadOnIdle(isPhone, connection)).toBe(expected)
  })
})

describe('app modules', () => {
  it.each(['academics', 'people', 'finance'] as const)('loads %s as a component', async (name) => {
    const module = await loadAppModule(name)
    expect(typeof module.default).toBe('function')
  })
})
