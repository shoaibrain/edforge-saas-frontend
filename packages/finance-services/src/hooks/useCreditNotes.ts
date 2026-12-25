/**
 * Credit notes: the school list (cursor-paged, filtered by status and type),
 * one student's notes, one note, and create / apply / cancel.
 */

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import type { CreateCreditNoteDto, CreditNote, CreditNoteStatus, CreditNoteType } from '@edforge/types'
import {
  applyCreditNote,
  cancelCreditNote,
  createCreditNote,
  getCreditNote,
  getCreditNotes,
  type CreditNoteListParams,
} from '../services/credit-notes.service'
import { useFinancePaginatedQuery } from './useFinancePaginatedQuery'
import { paymentKeys } from './usePayments'
import { ledgerAuditKeys } from './useLedgerAudit'

export interface CreditNoteFilters {
  status?: CreditNoteStatus
  type?: CreditNoteType
}

export const creditNoteKeys = {
  all: ['credit-notes'] as const,
  lists: (schoolId: string) => [...creditNoteKeys.all, 'list', schoolId] as const,
  list: (schoolId: string, filters: CreditNoteFilters = {}) =>
    [...creditNoteKeys.lists(schoolId), filters.status ?? 'all', filters.type ?? 'all'] as const,
  wholeSchool: (schoolId: string) => [...creditNoteKeys.lists(schoolId), 'whole-school'] as const,
  detail: (schoolId: string, creditNoteId: string) => [...creditNoteKeys.all, 'detail', schoolId, creditNoteId] as const,
}

const LIST_PAGE_SIZE = 50
const SCAN_PAGE_SIZE = 100
const SCAN_MAX_PAGES = 20

export function useCreditNotes(schoolId: string, filters: CreditNoteFilters = {}) {
  return useFinancePaginatedQuery<CreditNote, CreditNoteFilters>({
    queryKey: creditNoteKeys.list(schoolId, filters),
    queryFn: (params) => getCreditNotes(schoolId, params as CreditNoteListParams),
    filters,
    limit: LIST_PAGE_SIZE,
    enabled: !!schoolId,
  })
}

export function useCreditNote(schoolId: string, creditNoteId: string | undefined, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: creditNoteKeys.detail(schoolId, creditNoteId ?? ''),
    queryFn: () => getCreditNote(schoolId, creditNoteId!),
    enabled: (options.enabled ?? true) && !!schoolId && !!creditNoteId,
    staleTime: 30 * 1000,
  })
}

export interface SchoolCreditNotes {
  items: CreditNote[]
  /** False when the read stopped at its page budget with notes still unread. */
  complete: boolean
}

/** The school's credit notes read page by page, up to a budget; `complete` says whether it reached the end. */
export async function loadSchoolCreditNotes(schoolId: string): Promise<SchoolCreditNotes> {
  const items: CreditNote[] = []
  let cursor: string | undefined
  for (let page = 0; page < SCAN_MAX_PAGES; page++) {
    const res = await getCreditNotes(schoolId, { limit: SCAN_PAGE_SIZE, cursor })
    items.push(...res.items)
    if (!res.hasMore) return { items, complete: true }
    if (!res.lastEvaluatedKey) break
    cursor = res.lastEvaluatedKey
  }
  return { items, complete: false }
}

/**
 * Every credit note of the school, read page by page up to a budget: what
 * the Credit notes band counts. Create, apply and cancel invalidate it with
 * the list, so the two move together.
 */
export function useSchoolCreditNotes(schoolId: string) {
  return useQuery({
    queryKey: creditNoteKeys.wholeSchool(schoolId),
    queryFn: () => loadSchoolCreditNotes(schoolId),
    enabled: !!schoolId,
    staleTime: 60 * 1000,
  })
}

/**
 * One student's credit notes. The server cannot filter by student, so this
 * reads the school's notes (one cached read shared by every student) and
 * keeps this student's.
 */
export function useStudentCreditNotes(schoolId: string, studentId: string | null | undefined, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: creditNoteKeys.wholeSchool(schoolId),
    queryFn: () => loadSchoolCreditNotes(schoolId),
    enabled: (options.enabled ?? true) && !!schoolId && !!studentId,
    staleTime: 60 * 1000,
    select: (data: SchoolCreditNotes): SchoolCreditNotes => ({
      items: data.items.filter((n) => n.studentId === studentId),
      complete: data.complete,
    }),
  })
}

export function useCreateCreditNote(schoolId: string) {
  const queryClient = useQueryClient()
  // The published DTO has no `idempotencyKey` yet; the server reads it.
  return useMutation<CreditNote, Error, CreateCreditNoteDto & { idempotencyKey: string }>({
    networkMode: 'always',
    mutationFn: (data) => createCreditNote(schoolId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: creditNoteKeys.lists(schoolId) })
    },
  })
}

export interface ApplyCreditNoteRequest {
  creditNoteId: string
  invoiceId: string
  amount: number
}

/**
 * Apply part or all of a credit note to an invoice. The idempotency key is
 * bound to the request and kept by this hook until the server answers, so a
 * retry after a lost answer (no status, 502, 504) reuses it, even from a
 * reopened dialog; a changed request gets a new one.
 */
export function useApplyCreditNote(schoolId: string) {
  const queryClient = useQueryClient()
  const [keys] = useState(() => new IdempotencyKeys())
  return useMutation<CreditNote, Error, ApplyCreditNoteRequest>({
    networkMode: 'always',
    mutationFn: ({ creditNoteId, invoiceId, amount }) =>
      applyCreditNote(schoolId, creditNoteId, {
        invoiceId,
        amount,
        idempotencyKey: keys.keyFor({ creditNoteId, invoiceId, amount }),
      }),
    onSettled: (_note, error, { creditNoteId, invoiceId, amount }) => {
      keys.settle({ creditNoteId, invoiceId, amount }, error ?? undefined)
      // After a lost answer the apply may have landed: read both sides again.
      queryClient.invalidateQueries({ queryKey: creditNoteKeys.lists(schoolId) })
      queryClient.invalidateQueries({ queryKey: creditNoteKeys.detail(schoolId, creditNoteId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoice(schoolId, invoiceId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.dashboard(schoolId) })
      queryClient.invalidateQueries({ queryKey: [...paymentKeys.all, 'ledger', schoolId] })
      queryClient.invalidateQueries({ queryKey: [...paymentKeys.all, 'family-open-invoices', schoolId] })
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
    },
  })
}

export function useCancelCreditNote(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<void, Error, string>({
    networkMode: 'always',
    mutationFn: (creditNoteId) => cancelCreditNote(schoolId, creditNoteId),
    onSettled: (_r, _e, creditNoteId) => {
      queryClient.invalidateQueries({ queryKey: creditNoteKeys.lists(schoolId) })
      queryClient.invalidateQueries({ queryKey: creditNoteKeys.detail(schoolId, creditNoteId) })
    },
  })
}
