/**
 * Student papers (acadStudentDocuments; guardian read acadGuardianDocuments,
 * #2200 handoff 1.9). The list holds live papers only: a paper that was
 * replaced or deleted is not in it, so the screen keeps what it removed this
 * visit and offers Restore for that. A replacement starts as `scanning` and
 * settles to `ready` or `quarantined` in about 20 seconds.
 * Shapes: @aibrains/shared-types 0.126.0 `schemas/academics/student-document.schema`.
 */
import type {
  AddStudentDocumentDto,
  AddStudentDocumentResponseDto,
  StudentDocumentLegalHoldDto,
  StudentDocumentListDto,
  StudentDocumentResponseDto,
} from '@aibrains/shared-types'
import { apiDelete, apiGet, apiPost, apiPut, type RoleContext } from '../index'

const STAFF = { meta: { roleContext: 'Staff' } } as const

export type Paper = StudentDocumentResponseDto
export type PaperKind = Paper['documentType']
export type NewPaper = AddStudentDocumentDto
export type PaperAnnounced = AddStudentDocumentResponseDto

export const paperKeys = {
  all: ['student-papers'] as const,
  list: (studentId: string, schoolId: string) => ['student-papers', studentId, schoolId] as const,
}

const base = (studentId: string) => `/academics/students/${encodeURIComponent(studentId)}/documents`
const one = (studentId: string, documentId: string) => `${base(studentId)}/${encodeURIComponent(documentId)}`
const scope = (schoolId: string) => `?schoolId=${encodeURIComponent(schoolId)}`

/** A guardian reads as 'Parent'; everyone else on staff as 'Staff'. */
export function listPapers(studentId: string, schoolId: string, roleContext: RoleContext = 'Staff'): Promise<StudentDocumentListDto> {
  return apiGet<StudentDocumentListDto>(base(studentId), { schoolId }, { meta: { roleContext } })
}

export function announcePaper(studentId: string, schoolId: string, body: NewPaper): Promise<PaperAnnounced> {
  return apiPost<PaperAnnounced, NewPaper>(`${base(studentId)}${scope(schoolId)}`, body, STAFF)
}

/** A new file for the same paper; the old copy leaves the file once the new one passes its check. 409 DOCUMENT_ON_LEGAL_HOLD, REPLACEMENT_PENDING. */
export function announceReplacement(studentId: string, documentId: string, schoolId: string, body: NewPaper): Promise<PaperAnnounced> {
  return apiPost<PaperAnnounced, NewPaper>(`${one(studentId, documentId)}/replace${scope(schoolId)}`, body, STAFF)
}

export function completePaper(studentId: string, documentId: string, schoolId: string): Promise<Paper> {
  return apiPost<Paper>(`${one(studentId, documentId)}/complete${scope(schoolId)}`, undefined, STAFF)
}

/** 409 DOCUMENT_ON_LEGAL_HOLD while it is held. */
export function deletePaper(studentId: string, documentId: string, schoolId: string): Promise<void> {
  return apiDelete(`${one(studentId, documentId)}${scope(schoolId)}`, STAFF)
}

/** 409 DOCUMENT_REPLACED when its replacement is still on file. */
export function restorePaper(studentId: string, documentId: string, schoolId: string): Promise<Paper> {
  return apiPost<Paper>(`${one(studentId, documentId)}/restore${scope(schoolId)}`, undefined, STAFF)
}

/** TenantAdmin and Principal only (403 LEGAL_HOLD_NOT_ALLOWED); a reason is required to place one. */
export function setPaperHold(studentId: string, documentId: string, schoolId: string, body: StudentDocumentLegalHoldDto): Promise<Paper> {
  return apiPut<Paper, StudentDocumentLegalHoldDto>(`${one(studentId, documentId)}/legal-hold${scope(schoolId)}`, body, STAFF)
}
