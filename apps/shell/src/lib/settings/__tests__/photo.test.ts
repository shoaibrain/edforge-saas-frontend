import { describe, expect, it, vi } from 'vitest'
import { photoProblem, uploadPhoto } from '../photo'

describe('profile photo (R4B-6)', () => {
  it('takes a JPEG, PNG or WebP as large as a phone makes it', () => {
    expect(photoProblem({ type: 'image/jpeg', size: 10 })).toBeNull()
    expect(photoProblem({ type: 'image/webp', size: 7 * 1024 * 1024 })).toBeNull()
    expect(photoProblem({ type: 'image/gif', size: 10 })).toBe('type')
    expect(photoProblem({ type: 'image/png', size: 25 * 1024 * 1024 + 1 })).toBe('size')
    expect(photoProblem({ type: 'image/png', size: 0 })).toBe('size')
  })

  it('says the picture is unreadable, and sends nothing', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('decode')))
    const start = vi.fn()
    const file = new File(['not a picture'], 'a.jpg', { type: 'image/jpeg' })
    await expect(uploadPhoto(file, { start, complete: vi.fn() })).rejects.toMatchObject({ name: 'UnreadablePhotoError' })
    expect(start).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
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
