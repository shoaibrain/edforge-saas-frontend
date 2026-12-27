/**
 * A profile photo (#1628 R4B-6): JPEG, PNG or WebP, sent at 2 MB or less. Uploading is
 * three steps: ask for a signed URL, PUT the file there with the headers it
 * was signed with (no token: the URL is the permission), then tell the API
 * to use it. The photo is drawn again first, so its EXIF and GPS position
 * never leave the device.
 */
import { PHOTO_PICK_MAX_BYTES, photoForUpload } from '@edforge/ui/photo'
import type { PhotoUploadTicket } from '@/services/users.service'

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
const PHOTO_MAX_BYTES = 2 * 1024 * 1024

export type PhotoProblem = 'type' | 'size'

export function photoProblem(file: Pick<File, 'type' | 'size'>): PhotoProblem | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return 'type'
  if (file.size <= 0 || file.size > PHOTO_PICK_MAX_BYTES) return 'size'
  return null
}

export interface PhotoSteps {
  start: (body: { contentType: string; size: number }) => Promise<PhotoUploadTicket>
  complete: (key: string) => Promise<{ photoVersion: string; photoUrl: string }>
  put?: (url: string, init: RequestInit) => Promise<Response>
  /** Readies the file for upload. Default: `photoForUpload`. */
  prepare?: (file: File) => Promise<File>
}


export async function uploadPhoto(picked: File, steps: PhotoSteps): Promise<{ photoVersion: string; photoUrl: string }> {
  const file = await (steps.prepare ?? ((f: File) => photoForUpload(f, PHOTO_MAX_BYTES)))(picked)
  const ticket = await steps.start({ contentType: file.type, size: file.size })
  const put = steps.put ?? ((url: string, init: RequestInit) => fetch(url, init))
  const response = await put(ticket.uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type, ...ticket.headers } })
  if (!response.ok) throw Object.assign(new Error(`Photo upload failed (${response.status})`), { status: response.status })
  return steps.complete(ticket.key)
}
