/**
 * School document: the papers a school keeps about itself, about a staff
 * member and about a bus. Bus papers come with the server's next release.
 */
import type { AddRecordDocumentDto, AddRecordDocumentResponseDto, ExpiringDocumentsResponseDto, RecordDocumentListDto, RecordDocumentResponseDto } from '@aibrains/shared-types'
import { apiDelete, apiGet, apiPost } from '../../index'
import { asStaff, seg, SLOW_MS, useKindRead, useKindWrite, withSchool, type Access, type Id, type KindRead } from './read'
import { useOwnAccount } from './staff'
import type { ExpiringPaper, NewPaperKind } from './unpublished'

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
    fetch: () => apiGet<RecordDocumentListDto>(base(owner), { schoolId }, asStaff),
    ready: !!schoolId && known(owner), feature: 'acadRecordDocuments', canRead, awaitsRelease: !!owner.vehicleId,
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
    fetch: () => apiGet<Omit<ExpiringDocumentsResponseDto, 'items'> & { items: ExpiringPaper[] }>('/academics/school-documents/expiring', { schoolId, withinDays }, asStaff),
    ready: !!schoolId, feature: 'acadRecordDocuments', canRead, staleTime: SLOW_MS,
  })
}

/** Storage refused the file, or the connection dropped (no status). */
export class DocumentUploadError extends Error {
  constructor(readonly status?: number) {
    super(status ? `Storage refused the file (${status})` : 'The file did not reach storage')
    this.name = 'DocumentUploadError'
  }
}

/** The signed address carries its own permission, so this never goes through the API client. */
async function store(uploadUrl: string, file: File): Promise<void> {
  const response = await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } }).catch(() => undefined)
  if (!response?.ok) throw new DocumentUploadError(response?.status)
}

type DocumentDetails = Omit<AddRecordDocumentDto, 'fileName' | 'fileType' | 'fileSize' | 'documentType'> & { documentType: AddRecordDocumentDto['documentType'] | NewPaperKind }

/**
 * Adds a document: announces it, stores the file, then confirms it. When the
 * file does not get through, the announced record is taken back.
 */
export function useAddSchoolDocument(schoolId: Id, owner: PaperOwner = {}) {
  const at = (path: string) => withSchool(path, schoolId ?? '')
  return useKindWrite(async ({ file, details }: { file: File; details: DocumentDetails }) => {
    const { document, uploadUrl } = await apiPost<AddRecordDocumentResponseDto>(at(base(owner)), { ...details, fileName: file.name, fileType: file.type, fileSize: file.size }, asStaff)
    const path = `${base(owner)}/${seg(document.documentId)}`
    try {
      await store(uploadUrl, file)
      return await apiPost<RecordDocumentResponseDto>(at(`${path}/complete`), undefined, asStaff)
    } catch (error) {
      await apiDelete<void>(at(path), asStaff).catch(() => undefined)
      throw error
    }
  }, touched(schoolId))
}

export function useRemoveSchoolDocument(schoolId: Id, owner: PaperOwner = {}) {
  return useKindWrite((documentId: string) => apiDelete<void>(withSchool(`${base(owner)}/${seg(documentId)}`, schoolId ?? ''), asStaff), touched(schoolId))
}
