/**
 * Student document: the papers the school keeps for a student, and the
 * certificates it has issued to them.
 */
import type {
  AddStudentDocumentDto,
  AddStudentDocumentResponseDto,
  IssueDocumentDto,
  IssuedDocumentDownloadDto,
  IssuedDocumentListDto,
  IssuedDocumentResponseDto,
  ReissueDocumentDto,
  RevokeDocumentDto,
  StudentDocumentListDto,
  StudentDocumentResponseDto,
} from '@aibrains/shared-types'
import { apiDelete, apiGet, apiPost } from '../../index'
import { asStaff, metaFor, seg, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'
import { store } from './store'

export const studentDocumentKeys = {
  list: (schoolId: Id, studentId: Id, role?: string) => ['student-documents', schoolId, studentId, 'kept', role ?? null] as const,
  issued: (schoolId: Id, studentId: Id) => ['student-documents', schoolId, studentId, 'issued'] as const,
}

const at = (studentId: Id, part: 'documents' | 'issued-documents', rest = '') => `/academics/students/${seg(studentId ?? '')}/${part}${rest}`
const touched = (schoolId: Id, studentId: Id) => [['student-documents', schoolId, studentId]]

/** The papers kept for a student, only the kinds this person's role may read. Each link opens its file for two minutes. Adding is behind the school's switch, reading is not. */
export function useStudentDocuments(schoolId: Id, studentId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: studentDocumentKeys.list(schoolId, studentId, role),
    fetch: () => apiGet<StudentDocumentListDto>(at(studentId, 'documents'), { schoolId }, metaFor(role)),
    ready: !!schoolId && !!studentId, canRead,
  })
}

type PaperDetails = Omit<AddStudentDocumentDto, 'fileName' | 'fileType' | 'fileSize'>

/** Adds a paper as `useAddSchoolDocument` does: a file that doesn't get through takes its record back with it. */
export function useAddStudentDocument(schoolId: Id, studentId: Id) {
  const path = (rest = '') => withSchool(at(studentId, 'documents', rest), schoolId ?? '')
  return useKindWrite(async ({ file, details }: { file: File; details: PaperDetails }) => {
    const { document, uploadUrl } = await apiPost<AddStudentDocumentResponseDto>(path(), { ...details, fileName: file.name, fileType: file.type, fileSize: file.size }, asStaff)
    const added = `/${seg(document.documentId)}`
    try {
      await store(uploadUrl, file)
      return await apiPost<StudentDocumentResponseDto>(path(`${added}/complete`), undefined, asStaff)
    } catch (error) {
      await apiDelete<void>(path(added), asStaff).catch(() => undefined)
      throw error
    }
  }, touched(schoolId, studentId))
}

export function useRemoveStudentDocument(schoolId: Id, studentId: Id) {
  return useKindWrite((documentId: string) => apiDelete<void>(withSchool(at(studentId, 'documents', `/${seg(documentId)}`), schoolId ?? ''), asStaff), touched(schoolId, studentId))
}

/** The certificates issued to a student, with their numbers. For school leaders. */
export function useIssuedDocuments(schoolId: Id, studentId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: studentDocumentKeys.issued(schoolId, studentId),
    fetch: () => apiGet<IssuedDocumentListDto>(at(studentId, 'issued-documents'), { schoolId }, asStaff),
    ready: !!schoolId && !!studentId, feature: 'acadIssuedDocuments', canRead,
  })
}

/** Issues a certificate: it gets the school's next number, and its file never changes after that. */
export function useIssueDocument(schoolId: Id, studentId: Id) {
  return useKindWrite((body: IssueDocumentDto) => apiPost<IssuedDocumentResponseDto>(withSchool(at(studentId, 'issued-documents'), schoolId ?? ''), body, asStaff), touched(schoolId, studentId))
}

type IssuedRef = { issuedDocumentId: string }
const useIssuedAction = <Body extends object>(schoolId: Id, studentId: Id, action: 'reissue' | 'revoke') =>
  useKindWrite(({ issuedDocumentId, ...body }: Body & IssuedRef) => apiPost<IssuedDocumentResponseDto>(withSchool(at(studentId, 'issued-documents', `/${seg(issuedDocumentId)}/${action}`), schoolId ?? ''), body, asStaff), touched(schoolId, studentId))

/** A copy of a lost certificate: the same number, marked as a duplicate. */
export const useReissueDocument = (schoolId: Id, studentId: Id) => useIssuedAction<ReissueDocumentDto>(schoolId, studentId, 'reissue')
/** The certificate no longer counts. Its row stays, with the reason. */
export const useRevokeDocument = (schoolId: Id, studentId: Id) => useIssuedAction<RevokeDocumentDto>(schoolId, studentId, 'revoke')

/** Asks for a link to the file when the person opens it, since the link runs out. */
export function useOpenIssuedDocument(schoolId: Id, studentId: Id) {
  return useKindWrite((issuedDocumentId: string) => apiGet<IssuedDocumentDownloadDto>(at(studentId, 'issued-documents', `/${seg(issuedDocumentId)}/download`), { schoolId }, asStaff), [])
}
