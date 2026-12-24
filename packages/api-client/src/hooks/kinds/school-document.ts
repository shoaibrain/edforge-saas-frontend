/**
 * School document: the papers a school keeps about itself, and the ones it
 * keeps about a staff member. Reminders before one runs out are edforge #2388.
 */
import type { AddRecordDocumentDto, AddRecordDocumentResponseDto, ExpiringDocumentsResponseDto, RecordDocumentListDto, RecordDocumentResponseDto } from '@aibrains/shared-types'
import { apiDelete, apiGet, apiPost } from '../../index'
import { asStaff, seg, SLOW_MS, useKindRead, useKindWrite, withSchool, type Access, type Id, type KindRead } from './read'
import { useOwnAccount } from './staff'

export const schoolDocumentKeys = {
  list: (schoolId: Id, staffId?: Id) => ['record-documents', schoolId, staffId ?? 'school'] as const,
  expiring: (schoolId: Id, withinDays: number) => ['record-documents', schoolId, 'expiring', withinDays] as const,
}

const touched = (schoolId: Id) => [['record-documents', schoolId]]
const base = (staffId?: Id) => (staffId ? `/academics/staff/${seg(staffId)}/documents` : '/academics/school-documents')

/** The school's documents, or one staff member's when `staffId` is given. A `staffId` not known yet waits: it never reads the school's. */
export function useSchoolDocuments(schoolId: Id, options: Access & { staffId?: Id } = {}) {
  const { staffId, canRead } = options
  const waits = 'staffId' in options && !staffId
  return useKindRead({
    queryKey: schoolDocumentKeys.list(schoolId, waits ? 'not-known' : staffId),
    fetch: () => apiGet<RecordDocumentListDto>(base(staffId), { schoolId }, asStaff),
    ready: !!schoolId && !waits, feature: 'acadRecordDocuments', canRead,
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

/** School and staff documents past their date, or reaching it within `withinDays` (at most 120). */
export function useExpiringDocuments(schoolId: Id, withinDays = 30, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: schoolDocumentKeys.expiring(schoolId, withinDays),
    fetch: () => apiGet<ExpiringDocumentsResponseDto>('/academics/school-documents/expiring', { schoolId, withinDays }, asStaff),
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

type DocumentDetails = Omit<AddRecordDocumentDto, 'fileName' | 'fileType' | 'fileSize'>

/**
 * Adds a document: announces it, stores the file, then confirms it. When the
 * file does not get through, the announced record is taken back.
 */
export function useAddSchoolDocument(schoolId: Id, { staffId }: { staffId?: Id } = {}) {
  const at = (path: string) => withSchool(path, schoolId ?? '')
  return useKindWrite(async ({ file, details }: { file: File; details: DocumentDetails }) => {
    const { document, uploadUrl } = await apiPost<AddRecordDocumentResponseDto>(at(base(staffId)), { ...details, fileName: file.name, fileType: file.type, fileSize: file.size }, asStaff)
    const path = `${base(staffId)}/${seg(document.documentId)}`
    try {
      await store(uploadUrl, file)
      return await apiPost<RecordDocumentResponseDto>(at(`${path}/complete`), undefined, asStaff)
    } catch (error) {
      await apiDelete<void>(at(path), asStaff).catch(() => undefined)
      throw error
    }
  }, touched(schoolId))
}

export function useRemoveSchoolDocument(schoolId: Id, { staffId }: { staffId?: Id } = {}) {
  return useKindWrite((documentId: string) => apiDelete<void>(withSchool(`${base(staffId)}/${seg(documentId)}`, schoolId ?? ''), asStaff), touched(schoolId))
}
