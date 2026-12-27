/**
 * A student's own photo (design: pending/settings/student-photos, student-photo).
 * It is announced, PUT to the signed URL, then completed; the server checks the
 * student, the school's setting and the age again on both calls. The photo is
 * drawn again first, so its EXIF and GPS position never leave the device.
 */
import { stripImageMetadata } from '@edforge/ui/photo'
import type { AddStudentDocumentResponseDto, StudentDocumentResponseDto } from '@aibrains/shared-types'
import { apiGet, apiPost } from './api'
import { roleRequest } from './portal-role'
import { PHOTO_TYPES } from './settings/photo'

const MAX_EDGE = 1024
const asStudent = roleRequest('Student')

export const isPicture = (file: Pick<File, 'type' | 'size'>) => file.size > 0 && (PHOTO_TYPES as readonly string[]).includes(file.type)

/** The photo that shows for the student: the newest ready one, from the school or their own. */
export async function currentPicture(studentId: string, schoolId: string): Promise<StudentDocumentResponseDto | null> {
  const { items } = await apiGet<{ items: StudentDocumentResponseDto[] }>(`/academics/students/${studentId}/documents`, { schoolId }, asStudent)
  return items.find((d) => d.documentType === 'photo' && d.status === 'ready') ?? null
}

export async function sendOwnPicture(picked: File, studentId: string, schoolId: string): Promise<StudentDocumentResponseDto> {
  const file = typeof createImageBitmap === 'function' ? await stripImageMetadata(picked, { maxEdge: MAX_EDGE }) : picked
  const base = `/academics/students/${encodeURIComponent(studentId)}/photo`
  const query = `?schoolId=${encodeURIComponent(schoolId)}`
  const { document, uploadUrl } = await apiPost<AddStudentDocumentResponseDto>(
    `${base}${query}`,
    { documentType: 'photo', fileName: file.name, fileType: file.type, fileSize: file.size },
    asStudent,
  )
  const put = await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
  if (!put.ok) throw Object.assign(new Error(`Photo upload failed (${put.status})`), { status: put.status })
  return apiPost<StudentDocumentResponseDto>(`${base}/${document.documentId}/complete${query}`, undefined, asStudent)
}
