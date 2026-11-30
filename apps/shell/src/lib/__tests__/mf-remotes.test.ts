import { describe, expect, it, vi } from 'vitest'

vi.mock('@module-federation/enhanced/runtime', () => ({ preloadRemote: vi.fn(() => Promise.resolve()), registerRemotes: vi.fn() }))

import { preloadRemote } from '@module-federation/enhanced/runtime'
import { preloadAppRemote, shouldPreloadOnIdle } from '../mf-remotes'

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

describe('preloadAppRemote', () => {
  it('fetches one remote, once per session', () => {
    preloadAppRemote('academics')
    preloadAppRemote('academics')
    expect(preloadRemote).toHaveBeenCalledTimes(1)
    expect(preloadRemote).toHaveBeenCalledWith([{ nameOrAlias: 'academics' }])
  })
})
