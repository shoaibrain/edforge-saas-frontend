/**
 * Before a photo of a person leaves the device (A-1, D-14).
 *
 * `stripImageMetadata` redraws the picture on a canvas and encodes it again,
 * which drops EXIF (camera, time, GPS position) and any other metadata. The
 * orientation EXIF carried is applied first, so the photo stays upright.
 *
 * `studentPhotoUploadAllowed` says whether a student may upload their own
 * photo: only aged 13 to 18, and only where the school turned it on.
 */
import { studentSelfPhotoUploadAllowed } from '@aibrains/shared-types'

const REENCODED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
const JPEG_QUALITY = 0.92

export interface StripImageMetadataOptions {
  /** Longest edge in pixels; larger photos are scaled down. Default: keep the size. */
  maxEdge?: number
}

export async function stripImageMetadata(file: File, options: StripImageMetadataOptions = {}): Promise<File> {
  const type = (REENCODED_TYPES as readonly string[]).includes(file.type) ? file.type : 'image/jpeg'
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const scale = options.maxEdge ? Math.min(1, options.maxEdge / Math.max(bitmap.width, bitmap.height)) : 1
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const blob = await drawToBlob(bitmap, width, height, type)
    const name = type === file.type ? file.name : file.name.replace(/\.[^.]*$/, '') + '.jpg'
    return new File([blob], name, { type: blob.type || type, lastModified: Date.now() })
  } finally {
    bitmap.close()
  }
}

async function drawToBlob(bitmap: ImageBitmap, width: number, height: number, type: string): Promise<Blob> {
  const quality = type === 'image/png' ? undefined : JPEG_QUALITY
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas is not available')
    context.drawImage(bitmap, 0, 0, width, height)
    return canvas.convertToBlob({ type, quality })
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available')
  context.drawImage(bitmap, 0, 0, width, height)
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the photo'))), type, quality),
  )
}

/** The largest picture that may be picked; it is made smaller on the device before it is sent. */
export const PHOTO_PICK_MAX_BYTES = 25 * 1024 * 1024

export class UnreadablePhotoError extends Error {
  constructor() {
    super('The picture could not be read')
    this.name = 'UnreadablePhotoError'
  }
}

/**
 * The copy of a picked photo that is uploaded: metadata dropped, at most
 * 1024px on the longest edge, and within `maxBytes`. A PNG that is still too
 * large at that size is redrawn at 640px, where it always fits 2 MB.
 */
export async function photoForUpload(file: File, maxBytes: number): Promise<File> {
  if (typeof createImageBitmap !== 'function') return file
  try {
    const first = await stripImageMetadata(file, { maxEdge: 1024 })
    return first.size <= maxBytes ? first : await stripImageMetadata(file, { maxEdge: 640 })
  } catch {
    throw new UnreadablePhotoError()
  }
}

export interface StudentPhotoPolicy {
  /** The student's birth date (Ed-Fi Student.birthDate, the API's `dateOfBirth`), `YYYY-MM-DD`. */
  birthDate?: string | null
  /** The school's `features.studentSelfPhotoUpload`; off when absent. */
  schoolAllowsSelfPhotos?: boolean | null
  /** The school's today, `YYYY-MM-DD`. */
  today: string
}

/**
 * May a student upload their own photo (A-1, edforge#2200 Q16)? Only when the
 * school turned it on and they are 13 to 18 in whole years; younger children's
 * photos come from the school or a guardian. A missing or unreadable birth date
 * answers no. The upload path on the server applies the same rule.
 */
export function studentPhotoUploadAllowed({ birthDate, schoolAllowsSelfPhotos, today }: StudentPhotoPolicy): boolean {
  return studentSelfPhotoUploadAllowed({ enabled: schoolAllowsSelfPhotos, birthDate, today })
}
