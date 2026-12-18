import { afterEach, describe, expect, it, vi } from 'vitest'
import { ageOn, stripImageMetadata, studentPhotoUploadAllowed } from '../photo'

describe('studentPhotoUploadAllowed', () => {
  const on = new Date('2026-12-18T00:00:00')

  it('allows a child under 13 and an adult over 18', () => {
    expect(studentPhotoUploadAllowed({ birthDate: '2016-05-01', on })).toBe(true)
    expect(studentPhotoUploadAllowed({ birthDate: '2007-01-01', on })).toBe(true)
  })

  it('keeps ages 13 to 18 off unless the school allows', () => {
    expect(studentPhotoUploadAllowed({ birthDate: '2013-12-18', on })).toBe(false)
    expect(studentPhotoUploadAllowed({ birthDate: '2008-12-19', on })).toBe(false)
    expect(studentPhotoUploadAllowed({ birthDate: '2011-03-02', on, schoolAllowsTeenPhotos: true })).toBe(true)
  })

  it('keeps the gate shut without a valid birth date', () => {
    expect(studentPhotoUploadAllowed({ on })).toBe(false)
    expect(studentPhotoUploadAllowed({ birthDate: 'not a date', on })).toBe(false)
  })

  it('counts whole years', () => {
    expect(ageOn('2013-12-19', on)).toBe(12)
    expect(ageOn('2013-12-18', on)).toBe(13)
  })
})

describe('stripImageMetadata', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('redraws the photo upright and encodes it again, scaled to the longest edge', async () => {
    const close = vi.fn()
    const createImageBitmap = vi.fn(async () => ({ width: 4000, height: 3000, close }))
    const drawImage = vi.fn()
    const convertToBlob = vi.fn(async ({ type }: { type: string }) => new Blob(['clean'], { type }))
    class FakeOffscreenCanvas {
      constructor(public width: number, public height: number) {}
      getContext() { return { drawImage } }
      convertToBlob = convertToBlob
    }
    vi.stubGlobal('createImageBitmap', createImageBitmap)
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas)

    const out = await stripImageMetadata(new File(['exif+gps'], 'me.jpg', { type: 'image/jpeg' }), { maxEdge: 1000 })

    expect(createImageBitmap).toHaveBeenCalledWith(expect.any(File), { imageOrientation: 'from-image' })
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1000, 750)
    expect(convertToBlob).toHaveBeenCalledWith({ type: 'image/jpeg', quality: 0.92 })
    expect(out.name).toBe('me.jpg')
    expect(out.type).toBe('image/jpeg')
    expect(await out.text()).toBe('clean')
    expect(close).toHaveBeenCalled()
  })
})
