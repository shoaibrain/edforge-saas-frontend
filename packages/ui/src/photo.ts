/**
 * Before a photo of a person leaves the device (A-1, D-14).
 *
 * `stripImageMetadata` redraws the picture on a canvas and encodes it again,
 * which drops EXIF (camera, time, GPS position) and any other metadata. The
 * orientation EXIF carried is applied first, so the photo stays upright.
 *
 * `studentPhotoUploadAllowed` keeps uploads of a student aged 13 to 18 off
 * unless the school has turned them on.
 */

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

export const PROTECTED_STUDENT_AGE = { from: 13, to: 18 } as const

/** Whole years between a birth date and `on`, or undefined without a valid date. */
export function ageOn(birthDate: string | Date | null | undefined, on: Date = new Date()): number | undefined {
  if (!birthDate) return undefined
  const born = typeof birthDate === 'string' ? new Date(birthDate) : birthDate
  if (Number.isNaN(born.getTime())) return undefined
  let age = on.getFullYear() - born.getFullYear()
  const beforeBirthday =
    on.getMonth() < born.getMonth() || (on.getMonth() === born.getMonth() && on.getDate() < born.getDate())
  if (beforeBirthday) age -= 1
  return age
}

export interface StudentPhotoPolicy {
  /** The student's birth date (Ed-Fi Student.birthDate), ISO `YYYY-MM-DD`. */
  birthDate?: string | Date | null
  /** The school allows photos of students aged 13 to 18. */
  schoolAllowsTeenPhotos?: boolean
  on?: Date
}

/**
 * May a photo of this student be uploaded? Off for ages 13 to 18 unless the
 * school allows it; also off when the age is unknown and the school does not
 * allow it, so a missing birth date never opens the gate.
 */
export function studentPhotoUploadAllowed({ birthDate, schoolAllowsTeenPhotos = false, on }: StudentPhotoPolicy): boolean {
  if (schoolAllowsTeenPhotos) return true
  const age = ageOn(birthDate, on)
  if (age === undefined) return false
  return age < PROTECTED_STUDENT_AGE.from || age > PROTECTED_STUDENT_AGE.to
}
