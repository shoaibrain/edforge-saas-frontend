import { describe, expect, it } from 'vitest'
import { avatarUrl } from '@edforge/ui/avatar'
import { userAvatarSrc } from '../useCurrentUserAvatar'

const USER = '3f2a1b0c-1111-4222-8333-444455556666'
const STAFF = '9e8d7c6b-aaaa-4bbb-8ccc-ddddeeeeffff'

describe('userAvatarSrc', () => {
  it("seeds with the linked staff record, so the header matches the staff roster", () => {
    expect(userAvatarSrc({ userId: USER, staffId: STAFF }, USER)).toBe(avatarUrl('staff', STAFF))
  })

  it('falls back to the user id', () => {
    expect(userAvatarSrc({ userId: USER }, USER)).toBe(avatarUrl('user', USER))
    expect(userAvatarSrc(undefined, USER)).toBe(avatarUrl('user', USER))
  })

  it("prefers the user's own picture", () => {
    expect(userAvatarSrc({ userId: USER, staffId: STAFF, avatarUrl: 'https://cdn.test/me.png' }, USER)).toBe(
      'https://cdn.test/me.png',
    )
  })

  it('returns nothing without an id', () => {
    expect(userAvatarSrc(undefined, undefined)).toBeUndefined()
  })
})
