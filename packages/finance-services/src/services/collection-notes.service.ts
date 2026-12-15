import { apiGet, apiPost } from '@edforge/api-client'
import type { CollectionNote, CollectionNoteInput } from '@edforge/types'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'
import type { FinancePaginatedResponse } from '../types/pagination'

/** Newest first (edforge#1875). */
export async function getCollectionNotes(schoolId: string, studentId: string): Promise<CollectionNote[]> {
  const response = await apiGet<FinancePaginatedResponse<CollectionNote> | CollectionNote[]>(
    `/finance/schools/${schoolId}/collection-notes`,
    { studentId },
  )
  return normalizeFinanceListResponse(response).items
}

export function createCollectionNote(schoolId: string, body: CollectionNoteInput): Promise<CollectionNote> {
  return apiPost<CollectionNote>(`/finance/schools/${schoolId}/collection-notes`, body)
}
