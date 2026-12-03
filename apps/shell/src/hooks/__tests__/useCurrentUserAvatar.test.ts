import { describe, expect, it } from 'vitest'
import { userAvatarSrc } from '../useCurrentUserAvatar'

describe('userAvatarSrc', () => {
  it("shows the user's own picture", () => {
    expect(userAvatarSrc({ avatarUrl: 'https://cdn.test/me.png' })).toBe('https://cdn.test/me.png')
  })

  it('has no generated picture, so the avatar shows initials (#752 UI-06)', () => {
    expect(userAvatarSrc({})).toBeUndefined()
    expect(userAvatarSrc(undefined)).toBeUndefined()
  })
})
