import { describe, expect, it } from 'vitest'
import { avatarUrl } from '@edforge/ui/avatar'
import { rowPhotoPath, userAvatarSrc } from '../useCurrentUserAvatar'

const USER = '3f2a1b0c-1111-4222-8333-444455556666'
const STAFF = '9e8d7c6b-aaaa-4bbb-8ccc-ddddeeeeffff'

describe('userAvatarSrc', () => {
  it('seeds with the linked staff record, so the header matches the staff roster', () => {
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

describe('rowPhotoPath', () => {
  it('asks the API for the 96px copy of a user or staff photo, keeping the version', () => {
    expect(rowPhotoPath(`/users/${USER}/photo?v=3`)).toBe(`/users/${USER}/photo?v=3&size=96`)
    expect(rowPhotoPath(`/staff/${STAFF}/photo?v=a%2Fb`)).toBe(`/staff/${STAFF}/photo?v=a%2Fb&size=96`)
    expect(rowPhotoPath(`/users/${USER}/photo`)).toBe(`/users/${USER}/photo?size=96`)
    expect(rowPhotoPath(`/users/${USER}/photo?v=3&size=96`)).toBe(`/users/${USER}/photo?v=3&size=96`)
  })

  it('leaves a signed or absolute URL as it came, so its signature holds', () => {
    const signed = 'https://bucket.s3.amazonaws.com/photos/u.webp?X-Amz-Signature=abc&X-Amz-Expires=300'
    expect(rowPhotoPath(signed)).toBe(signed)
    expect(rowPhotoPath('https://api.test/users/u/photo?v=1')).toBe('https://api.test/users/u/photo?v=1')
    expect(rowPhotoPath('/schools/s/logo?v=1')).toBe('/schools/s/logo?v=1')
  })

  it('returns nothing without a path', () => {
    expect(rowPhotoPath(undefined)).toBeUndefined()
    expect(rowPhotoPath('')).toBeUndefined()
  })
})
