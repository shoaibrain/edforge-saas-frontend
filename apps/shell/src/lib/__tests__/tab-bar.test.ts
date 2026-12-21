import { describe, expect, it } from 'vitest'
import { remoteForPath } from '../tab-bar'

describe('remoteForPath', () => {
  it('maps module routes to their remote and everything else to none', () => {
    expect(remoteForPath('/academics')).toBe('academics')
    expect(remoteForPath('/people/staff')).toBe('people')
    expect(remoteForPath('/finance?tab=x')).toBe('finance')
    expect(remoteForPath('/settings')).toBeNull()
    expect(remoteForPath('/home')).toBeNull()
  })
})
