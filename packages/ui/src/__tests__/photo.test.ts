import { afterEach, describe, expect, it, vi } from 'vitest'
import { stripImageMetadata, studentPhotoUploadAllowed } from '../photo'

describe('studentPhotoUploadAllowed', () => {
  const today = '2026-12-18'
  const on = (birthDate: string | null | undefined, schoolAllowsSelfPhotos?: boolean | null) =>
    studentPhotoUploadAllowed({ birthDate, schoolAllowsSelfPhotos, today })

  it('stays off by default, whatever the age', () => {
    expect(on('2011-03-02')).toBe(false)
    expect(on('2011-03-02', null)).toBe(false)
    expect(on('2011-03-02', false)).toBe(false)
  })

  it('lets a student aged 13 to 18 upload once the school allows it', () => {
    expect(on('2013-12-18', true)).toBe(true)
    expect(on('2011-03-02', true)).toBe(true)
    expect(on('2007-12-19', true)).toBe(true)
  })

  it('never lets a child under 13 upload, nor anyone past 18', () => {
    expect(on('2013-12-19', true)).toBe(false)
    expect(on('2016-05-01', true)).toBe(false)
    expect(on('2007-12-18', true)).toBe(false)
  })

  it('keeps the gate shut without a valid birth date', () => {
    expect(on(undefined, true)).toBe(false)
    expect(on('not a date', true)).toBe(false)
    expect(on('2030-01-01', true)).toBe(false)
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
