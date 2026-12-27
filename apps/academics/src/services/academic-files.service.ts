/**
 * Student documents and classwork files (academics service,
 * student-documents.controller and classwork-attachments.controller). A file
 * is announced, PUT to the signed URL, then completed (lib/presigned-upload).
 * Lists are always served; writes are refused while their flag is off.
 */
import { apiDelete, apiGet, apiPost, apiPut } from '../lib/api'
import type { StudentDocumentResponseDto } from '@aibrains/shared-types'
import { presignedUpload, type UploadProgress } from '../lib/presigned-upload'
import type {
  AddClassworkAttachmentResult,
  AddClassworkFileBody,
  AddStudentDocumentBody,
  AddStudentDocumentResult,
  ClassworkAttachmentList,
  StudentDocument,
  StudentDocumentList,
} from '../types/wave1'

/** GET /academics/students/:studentId/documents?schoolId= */
export async function getStudentDocuments(studentId: string, schoolId: string): Promise<StudentDocumentList> {
  return apiGet<StudentDocumentList>(`/academics/students/${studentId}/documents`, { schoolId })
}

/** POST /academics/students/:studentId/documents?schoolId= — 409 STUDENT_DOCUMENTS_DISABLED while `acadStudentDocuments` is off. */
export async function addStudentDocument(studentId: string, schoolId: string, body: AddStudentDocumentBody): Promise<AddStudentDocumentResult> {
  return apiPost<AddStudentDocumentResult>(`/academics/students/${studentId}/documents?schoolId=${schoolId}`, body)
}

/** POST /academics/students/:studentId/documents/:documentId/complete?schoolId= */
export async function completeStudentDocument(studentId: string, documentId: string, schoolId: string): Promise<StudentDocument> {
  return apiPost<StudentDocument>(`/academics/students/${studentId}/documents/${documentId}/complete?schoolId=${schoolId}`)
}

/** DELETE /academics/students/:studentId/documents/:documentId?schoolId= — hides it; storage keeps the file. */
export async function removeStudentDocument(studentId: string, documentId: string, schoolId: string): Promise<void> {
  return apiDelete(`/academics/students/${studentId}/documents/${documentId}?schoolId=${schoolId}`)
}

/** POST .../documents/:documentId/restore?schoolId= — brings a removed document back, within the recycle window. */
export async function restoreStudentDocument(studentId: string, documentId: string, schoolId: string): Promise<StudentDocumentResponseDto> {
  return apiPost<StudentDocumentResponseDto>(`/academics/students/${studentId}/documents/${documentId}/restore?schoolId=${schoolId}`)
}

/** PUT .../documents/:documentId/legal-hold?schoolId= — a principal or organization admin only; placing one needs a reason. */
export async function setStudentDocumentHold(studentId: string, documentId: string, schoolId: string, body: { legalHold: boolean; reason?: string }): Promise<StudentDocumentResponseDto> {
  return apiPut<StudentDocumentResponseDto>(`/academics/students/${studentId}/documents/${documentId}/legal-hold?schoolId=${schoolId}`, body)
}

const itemScope = (schoolId: string, sectionId: string) => `schoolId=${schoolId}&sectionId=${sectionId}`

/** GET /academics/classwork/:itemId/attachments?schoolId=&sectionId= */
export async function getClassworkAttachments(itemId: string, schoolId: string, sectionId: string): Promise<ClassworkAttachmentList> {
  return apiGet<ClassworkAttachmentList>(`/academics/classwork/${itemId}/attachments`, { schoolId, sectionId })
}

/** POST /academics/classwork/:itemId/attachments?schoolId=&sectionId= — 409 CLASSWORK_ATTACHMENTS_DISABLED while `acadClassworkAttachments` is off. */
export async function addClassworkAttachment(itemId: string, schoolId: string, sectionId: string, body: AddClassworkFileBody): Promise<AddClassworkAttachmentResult> {
  return apiPost<AddClassworkAttachmentResult>(`/academics/classwork/${itemId}/attachments?${itemScope(schoolId, sectionId)}`, body)
}

/** POST /academics/classwork/:itemId/attachments/:attachmentId/complete?schoolId=&sectionId= */
export async function completeClassworkAttachment(itemId: string, attachmentId: string, schoolId: string, sectionId: string): Promise<AddClassworkAttachmentResult> {
  return apiPost<AddClassworkAttachmentResult>(`/academics/classwork/${itemId}/attachments/${attachmentId}/complete?${itemScope(schoolId, sectionId)}`)
}

/** DELETE /academics/classwork/:itemId/attachments/:attachmentId?schoolId=&sectionId= */
export async function removeClassworkAttachment(itemId: string, attachmentId: string, schoolId: string, sectionId: string): Promise<void> {
  return apiDelete(`/academics/classwork/${itemId}/attachments/${attachmentId}?${itemScope(schoolId, sectionId)}`)
}

/** Announce, upload and complete one document; a failed upload or check takes the pending document back. */
export function uploadStudentDocument(
  studentId: string,
  schoolId: string,
  file: File,
  meta: Pick<AddStudentDocumentBody, 'documentType' | 'issuerDocumentIdentificationCode' | 'documentTitle'>,
  onProgress?: (p: UploadProgress) => void,
  /** The document this file takes the place of. */
  replaces?: string,
): Promise<StudentDocument> {
  return presignedUpload(
    file,
    {
      announce: () => {
        const body = { ...meta, fileName: file.name, fileType: file.type, fileSize: file.size }
        return replaces
          ? apiPost<AddStudentDocumentResult>(`/academics/students/${studentId}/documents/${replaces}/replace?schoolId=${schoolId}`, body)
          : addStudentDocument(studentId, schoolId, body)
      },
      uploadUrl: (a) => a.uploadUrl,
      confirm: (a) => completeStudentDocument(studentId, a.document.documentId, schoolId),
      discard: (a) => removeStudentDocument(studentId, a.document.documentId, schoolId),
    },
    onProgress,
  )
}

/** Announce, upload and complete one classwork file; a failed upload or check frees its place on the item. */
export function uploadClassworkFile(
  itemId: string,
  schoolId: string,
  sectionId: string,
  file: File,
  onProgress?: (p: UploadProgress) => void,
): Promise<AddClassworkAttachmentResult> {
  return presignedUpload(
    file,
    {
      announce: () => addClassworkAttachment(itemId, schoolId, sectionId, { kind: 'file', fileName: file.name, fileType: file.type, fileSize: file.size }),
      uploadUrl: (a) => a.uploadUrl,
      confirm: (a) => completeClassworkAttachment(itemId, a.attachment.attachmentId, schoolId, sectionId),
      discard: (a) => removeClassworkAttachment(itemId, a.attachment.attachmentId, schoolId, sectionId),
    },
    onProgress,
  )
}
