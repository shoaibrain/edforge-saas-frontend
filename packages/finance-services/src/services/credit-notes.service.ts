/**
 * Credit notes: scholarships, grants and fee waivers granted to one student,
 * applied to that student's invoices. School-scoped under
 * /finance/schools/:schoolId/credit-notes. The list filters by status and
 * type only; there is no student filter on the server.
 */

import { apiDelete, apiGet, apiPost } from '@edforge/api-client'
import type {
  ApplyCreditNoteDto,
  CreateCreditNoteDto,
  CreditNote,
  CreditNoteStatus,
  CreditNoteType,
} from '@edforge/types'
import type { FinancePaginatedResponse } from '../types/pagination'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'

export interface CreditNoteListParams {
  status?: CreditNoteStatus
  type?: CreditNoteType
  limit?: number
  cursor?: string
}

const base = (schoolId: string) => `/finance/schools/${schoolId}/credit-notes`

export async function getCreditNotes(
  schoolId: string,
  params: CreditNoteListParams = {},
): Promise<FinancePaginatedResponse<CreditNote>> {
  const query = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''))
  return normalizeFinanceListResponse(
    await apiGet<FinancePaginatedResponse<CreditNote> | CreditNote[]>(base(schoolId), query),
  )
}

export function getCreditNote(schoolId: string, creditNoteId: string): Promise<CreditNote> {
  return apiGet<CreditNote>(`${base(schoolId)}/${creditNoteId}`)
}

export function createCreditNote(schoolId: string, data: CreateCreditNoteDto): Promise<CreditNote> {
  return apiPost<CreditNote, CreateCreditNoteDto>(base(schoolId), data)
}

/** The idempotency key travels in the body; a retry with the same key applies once. */
export function applyCreditNote(schoolId: string, creditNoteId: string, data: ApplyCreditNoteDto): Promise<CreditNote> {
  return apiPost<CreditNote, ApplyCreditNoteDto>(`${base(schoolId)}/${creditNoteId}/apply`, {
    invoiceId: data.invoiceId,
    amount: data.amount,
    idempotencyKey: data.idempotencyKey,
  })
}

/** Cancels an active credit note (204). What was already applied stays applied. */
export function cancelCreditNote(schoolId: string, creditNoteId: string): Promise<void> {
  return apiDelete<void>(`${base(schoolId)}/${creditNoteId}`)
}
