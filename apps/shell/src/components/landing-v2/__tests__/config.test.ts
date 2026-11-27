import { describe, it, expect } from 'vitest'
import { resolveAssetUrl, LANDING_VIDEOS, LANDING_VIDEO_POSTERS } from '../config'

describe('resolveAssetUrl', () => {
  it('returns a /landing-prefixed URL by default', () => {
    expect(resolveAssetUrl('foo.mp4')).toBe('/landing/foo.mp4')
  })

  it('strips leading slashes from the filename', () => {
    expect(resolveAssetUrl('/foo.mp4')).toBe('/landing/foo.mp4')
    expect(resolveAssetUrl('//foo.mp4')).toBe('/landing/foo.mp4')
  })

  it('resolves canonical video filenames', () => {
    expect(resolveAssetUrl(LANDING_VIDEOS.platformOverview)).toBe(
      '/landing/platform-overview.mp4'
    )
    expect(resolveAssetUrl(LANDING_VIDEOS.district)).toBe('/landing/district.mp4')
    expect(resolveAssetUrl(LANDING_VIDEOS.teachers)).toBe('/landing/teachers.mp4')
    expect(resolveAssetUrl(LANDING_VIDEOS.students)).toBe('/landing/students.mp4')
  })

  it('resolves canonical poster image filenames for all four videos', () => {
    expect(resolveAssetUrl(LANDING_VIDEO_POSTERS.platformOverview)).toBe(
      '/landing/platform-overview-poster.jpg'
    )
    expect(resolveAssetUrl(LANDING_VIDEO_POSTERS.district)).toBe('/landing/district-poster.jpg')
    expect(resolveAssetUrl(LANDING_VIDEO_POSTERS.teachers)).toBe('/landing/teachers-poster.jpg')
    expect(resolveAssetUrl(LANDING_VIDEO_POSTERS.students)).toBe('/landing/students-poster.jpg')
  })
})
