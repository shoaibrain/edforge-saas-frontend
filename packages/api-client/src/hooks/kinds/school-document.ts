/**
 * School document: the papers a school keeps about itself, about a staff
 * member and about a bus.
 */
import type { AddRecordDocumentDto, AddRecordDocumentResponseDto, ExpiringDocumentsResponseDto, RecordDocumentListDto, RecordDocumentResponseDto } from '@aibrains/shared-types'
import { apiDelete, apiGet, apiPost } from '../../index'
import { asStaff, seg, SLOW_MS, useKindRead, useKindWrite, withSchool, type Access, type Id, type KindRead } from './read'
import { useOwnAccount } from './staff'
import { store, type StoreOptions } from './store'

export { DocumentUploadError } from './store'

/** Whose papers: a staff member's, a bus's, or the school's own when neither is named. An id that is named and not known yet asks nothing. */
export interface PaperOwner {
  staffId?: Id
  vehicleId?: Id
}

/** False while the page names a staff member or a bus and doesn't have their id, so the school's own papers never show in their place. */
const known = (owner: PaperOwner) => Object.values(owner).every(Boolean)

export const schoolDocumentKeys = {
  list: (schoolId: Id, owner: PaperOwner = {}) => ['record-documents', schoolId, known(owner) ? (owner.staffId ?? owner.vehicleId ?? 'school') : 'not-known'] as const,
  expiring: (schoolId: Id, withinDays: number) => ['record-documents', schoolId, 'expiring', withinDays] as const,
}

const touched = (schoolId: Id) => [['record-documents', schoolId]]
function base({ staffId, vehicleId }: PaperOwner) {
  if (staffId) return `/academics/staff/${seg(staffId)}/documents`
  return vehicleId ? `/academics/transport/vehicles/${seg(vehicleId)}/documents` : '/academics/school-documents'
}

export function useSchoolDocuments(schoolId: Id, { canRead, ...owner }: Access & PaperOwner = {}) {
  return useKindRead({
    queryKey: schoolDocumentKeys.list(schoolId, owner),
    fetch: () => readSchoolDocuments(schoolId!, owner),
    ready: !!schoolId && known(owner), canRead, awaitsRelease: !!owner.vehicleId,
    // Bus papers sit behind their own switch on the server.
    feature: 'vehicleId' in owner ? 'acadVehicleDocuments' : 'acadRecordDocuments',
  })
}

/**
 * The signed-in person's own papers, each with the day it runs out. `missing` for someone who is not staff.
 * The school adds and replaces papers; a teacher has no right to on the server.
 */
export function useOwnPapers(schoolId: Id, userId: Id, { canRead }: Access = {}): KindRead<RecordDocumentListDto> {
  const own = useOwnAccount(userId, { canRead })
  const papers = useSchoolDocuments(schoolId, { staffId: own.data?.staffId, canRead })
  if (papers.state === 'off') return papers
  if (own.state !== 'ready') return { ...own, data: undefined }
  return own.data?.staffId ? papers : { ...own, state: 'missing', data: undefined }
}

/** Papers past their date, or reaching it within `withinDays` (at most 120). The first warning comes at 60 days. */
export function useExpiringDocuments(schoolId: Id, withinDays = 60, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: schoolDocumentKeys.expiring(schoolId, withinDays),
    fetch: () => apiGet<ExpiringDocumentsResponseDto>('/academics/school-documents/expiring', { schoolId, withinDays }, asStaff),
    ready: !!schoolId, feature: 'acadRecordDocuments', canRead, staleTime: SLOW_MS,
  })
}

export type DocumentDetails = Omit<AddRecordDocumentDto, 'fileName' | 'fileType' | 'fileSize'>

const at = (schoolId: Id, path: string) => withSchool(path, schoolId ?? '')

/**
 * Sends a document: announces it, stores the file, then confirms it. When the
 * file does not get through or is stopped, the announced record is taken back.
 */
export async function sendSchoolDocument(schoolId: Id, owner: PaperOwner, { file, details }: { file: File; details: DocumentDetails }, options?: StoreOptions): Promise<RecordDocumentResponseDto> {
  const { document, uploadUrl } = await apiPost<AddRecordDocumentResponseDto>(at(schoolId, base(owner)), { ...details, fileName: file.name, fileType: file.type, fileSize: file.size }, asStaff)
  const path = `${base(owner)}/${seg(document.documentId)}`
  try {
    await store(uploadUrl, file, options)
    return await apiPost<RecordDocumentResponseDto>(at(schoolId, `${path}/complete`), undefined, asStaff)
  } catch (error) {
    await apiDelete<void>(at(schoolId, path), asStaff).catch(() => undefined)
    throw error
  }
}

export const removeSchoolDocument = (schoolId: Id, owner: PaperOwner, documentId: string) => apiDelete<void>(at(schoolId, `${base(owner)}/${seg(documentId)}`), asStaff)
export const readSchoolDocuments = (schoolId: string, owner: PaperOwner) => apiGet<RecordDocumentListDto>(base(owner), { schoolId }, asStaff)

export function useAddSchoolDocument(schoolId: Id, owner: PaperOwner = {}) {
  return useKindWrite((input: { file: File; details: DocumentDetails }) => sendSchoolDocument(schoolId, owner, input), touched(schoolId))
}

export function useRemoveSchoolDocument(schoolId: Id, owner: PaperOwner = {}) {
  return useKindWrite((documentId: string) => removeSchoolDocument(schoolId, owner, documentId), touched(schoolId))
}
