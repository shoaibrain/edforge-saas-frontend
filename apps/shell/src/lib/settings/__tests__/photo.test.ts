import { describe, expect, it, vi } from 'vitest'
import { photoProblem, uploadPhoto } from '../photo'

describe('profile photo (R4B-6)', () => {
  it('takes a JPEG, PNG or WebP of 2 MB or less', () => {
    expect(photoProblem({ type: 'image/jpeg', size: 10 })).toBeNull()
    expect(photoProblem({ type: 'image/webp', size: 2 * 1024 * 1024 })).toBeNull()
    expect(photoProblem({ type: 'image/gif', size: 10 })).toBe('type')
    expect(photoProblem({ type: 'image/png', size: 2 * 1024 * 1024 + 1 })).toBe('size')
    expect(photoProblem({ type: 'image/png', size: 0 })).toBe('size')
  })

  it('does not use the photo when the upload itself fails', async () => {
    const complete = vi.fn()
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    await expect(
      uploadPhoto(file, {
        start: async () => ({ uploadUrl: 'https://u.test', key: 'k', expiresIn: 60 }),
        complete,
        put: async () => ({ ok: false, status: 403 }) as Response,
        prepare: async (f) => f,
      }),
    ).rejects.toMatchObject({ status: 403 })
    expect(complete).not.toHaveBeenCalled()
  })
})
