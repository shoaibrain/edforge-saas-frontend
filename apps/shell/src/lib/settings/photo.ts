/**
 * A profile photo (#1628 R4B-6): JPEG, PNG or WebP up to 2 MB. Uploading is
 * three steps: ask for a signed URL, PUT the file there with the headers it
 * was signed with (no token: the URL is the permission), then tell the API
 * to use it. The photo is drawn again first, so its EXIF and GPS position
 * never leave the device.
 */
import { stripImageMetadata } from '@edforge/ui/photo'
import type { PhotoUploadTicket } from '@/services/users.service'

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
const PHOTO_MAX_BYTES = 2 * 1024 * 1024
const PHOTO_MAX_EDGE = 1024

export type PhotoProblem = 'type' | 'size'

export function photoProblem(file: Pick<File, 'type' | 'size'>): PhotoProblem | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return 'type'
  if (file.size <= 0 || file.size > PHOTO_MAX_BYTES) return 'size'
  return null
}

export interface PhotoSteps {
  start: (body: { contentType: string; size: number }) => Promise<PhotoUploadTicket>
  complete: (key: string) => Promise<{ photoVersion: string; photoUrl: string }>
  put?: (url: string, init: RequestInit) => Promise<Response>
  /** Readies the file for upload. Default: `stripImageMetadata`. */
  prepare?: (file: File) => Promise<File>
}

export function prepareForUpload(file: File): Promise<File> {
  if (typeof createImageBitmap !== 'function') return Promise.resolve(file)
  return stripImageMetadata(file, { maxEdge: PHOTO_MAX_EDGE })
}

export async function uploadPhoto(picked: File, steps: PhotoSteps): Promise<{ photoVersion: string; photoUrl: string }> {
  const file = await (steps.prepare ?? prepareForUpload)(picked)
  const ticket = await steps.start({ contentType: file.type, size: file.size })
  const put = steps.put ?? ((url: string, init: RequestInit) => fetch(url, init))
  const response = await put(ticket.uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type, ...ticket.headers } })
  if (!response.ok) throw Object.assign(new Error(`Photo upload failed (${response.status})`), { status: response.status })
  return steps.complete(ticket.key)
}
