/**
 * useAgreements — TanStack Query hooks for family-billing agreements.
 *
 * Query-key factory + cursor-infinite list + detail/versions queries +
 * create/activate/cancel mutations. Reads use staleTime + enabled gates
 * (no polling — agreements change on operator action, not on a clock).
 * Mutations invalidate the agreement cache on success.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  Agreement,
  AgreementDetail,
  StudentAgreementSummary,
  AgreementVersion,
  AgreementStatus,
  CreateAgreementDto,
  ActivateAgreementDto,
  CancelAgreementDto,
  UpdateAgreementDto,
  AgreementListItem,
  AgreementListSummary,
} from '@edforge/types'
import { drainPages } from '../utils/drain-pages'
import {
  getAgreements,
  getAgreement,
  getAgreementVersions,
  getStudentAgreements,
  getStudentAgreementSummary,
  createAgreement,
  activateAgreement,
  cancelAgreement,
  updateAgreement,
} from '../services/agreements.service'
import type { AgreementListParams, AgreementListResponse } from '../services/agreements.service'
import { useFinancePaginatedQuery } from './useFinancePaginatedQuery'
import { useMoneyMutation } from './useMoneyMutation'
import { useSettledQuery } from '@edforge/api-client/settled-term'

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================

export const agreementKeys = {
  all: ['agreements'] as const,
  lists: (schoolId: string) => [...agreementKeys.all, 'list', schoolId] as const,
  list: (schoolId: string, status?: AgreementStatus, search?: string) =>
    [...agreementKeys.lists(schoolId), status ?? 'all', search ?? ''] as const,
  detail: (schoolId: string, agreementId: string) =>
    [...agreementKeys.all, 'detail', schoolId, agreementId] as const,
  versions: (schoolId: string, agreementId: string) =>
    [...agreementKeys.all, 'versions', schoolId, agreementId] as const,
  /** Under `lists`, so every agreement mutation refreshes it. */
  student: (schoolId: string, studentId: string, status?: AgreementStatus) =>
    [...agreementKeys.lists(schoolId), 'student', studentId, status ?? 'all'] as const,
  studentSummary: (schoolId: string, studentId: string) =>
    [...agreementKeys.all, 'student-summary', schoolId, studentId] as const,
}

// ============================================================================
// QUERIES
// ============================================================================

/**
 * Cursor-paginated agreements list, optionally filtered by status.
 * Returns the standard finance infinite-list result shape.
 */
export function useAgreements(
  schoolId: string,
  filters?: { status?: AgreementStatus; search?: string },
  options: { enabled?: boolean } = {},
) {
  const { query: asked, hold } = useSettledQuery(filters ?? {})
  const result = useFinancePaginatedQuery<Agreement, { status?: AgreementStatus; search?: string }>({
    queryKey: agreementKeys.list(schoolId, asked.status, asked.search),
    queryFn: (params) =>
      getAgreements(schoolId, params as AgreementListParams),
    filters: asked,
    limit: 50,
    enabled: (options.enabled ?? true) && !!schoolId && !hold,
  })
  const firstPage = result.firstPage as AgreementListResponse | undefined
  return { ...result, summary: firstPage?.summary }
}

export function useAgreement(schoolId: string, agreementId: string) {
  return useQuery<AgreementDetail>({
    queryKey: agreementKeys.detail(schoolId, agreementId),
    queryFn: () => getAgreement(schoolId, agreementId),
    enabled: !!schoolId && !!agreementId,
    staleTime: 30 * 1000,
  })
}

export function useAgreementVersions(schoolId: string, agreementId: string) {
  return useQuery<AgreementVersion[]>({
    queryKey: agreementKeys.versions(schoolId, agreementId),
    queryFn: () => getAgreementVersions(schoolId, agreementId),
    enabled: !!schoolId && !!agreementId,
    staleTime: 30 * 1000,
  })
}

export function useStudentAgreementSummary(schoolId: string, studentId: string) {
  return useQuery<StudentAgreementSummary>({
    queryKey: agreementKeys.studentSummary(schoolId, studentId),
    queryFn: () => getStudentAgreementSummary(studentId, schoolId),
    enabled: !!schoolId && !!studentId,
    staleTime: 30 * 1000,
  })
}

/** One student's agreements, every version; a refusal (no billing:manage, agreements off) is not retried. */
export function useStudentAgreements(
  schoolId: string,
  studentId: string,
  status?: AgreementStatus,
  options: { enabled?: boolean } = {},
) {
  return useQuery<Agreement[]>({
    queryKey: agreementKeys.student(schoolId, studentId, status),
    queryFn: () => getStudentAgreements(studentId, schoolId, status),
    enabled: (options.enabled ?? true) && !!schoolId && !!studentId,
    staleTime: 30 * 1000,
    retry: (count, error) => {
      const status = (error as { response?: { status?: number } } | null)?.response?.status
      return !(status !== undefined && status >= 400 && status < 500) && count < 2
    },
  })
}

// ============================================================================
// MUTATIONS
// ============================================================================

export function useCreateAgreement(schoolId: string) {
  const queryClient = useQueryClient()
  return useMoneyMutation<Agreement, Error, CreateAgreementDto>({
    mutationFn: (data) => createAgreement(schoolId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: agreementKeys.lists(schoolId) })
    },
  })
}

/**
 * Activate a draft agreement version. On success invalidates lists + the
 * specific agreement detail/versions. The 409 conflict codes
 * (`CONFLICTING_OPEN_INVOICES`, `AGREEMENT_OVERLAP`) surface as the mutation
 * error for the UI to branch on.
 */
export function useActivateAgreement(schoolId: string) {
  const queryClient = useQueryClient()
  return useMoneyMutation<
    Agreement,
    Error,
    { agreementId: string; data: ActivateAgreementDto }
  >({
    mutationFn: ({ agreementId, data }) =>
      activateAgreement(schoolId, agreementId, data),
    onSuccess: (_result, { agreementId }) => {
      queryClient.invalidateQueries({ queryKey: agreementKeys.lists(schoolId) })
      queryClient.invalidateQueries({
        queryKey: agreementKeys.detail(schoolId, agreementId),
      })
      queryClient.invalidateQueries({
        queryKey: agreementKeys.versions(schoolId, agreementId),
      })
    },
  })
}

export function useCancelAgreement(schoolId: string) {
  const queryClient = useQueryClient()
  return useMoneyMutation<
    Agreement,
    Error,
    { agreementId: string; data: CancelAgreementDto }
  >({
    mutationFn: ({ agreementId, data }) =>
      cancelAgreement(schoolId, agreementId, data),
    onSuccess: (_result, { agreementId }) => {
      queryClient.invalidateQueries({ queryKey: agreementKeys.lists(schoolId) })
      queryClient.invalidateQueries({
        queryKey: agreementKeys.detail(schoolId, agreementId),
      })
      queryClient.invalidateQueries({
        queryKey: agreementKeys.versions(schoolId, agreementId),
      })
    },
  })
}

/** Change an agreement's terms: on an active one the server writes version N+1 and supersedes it. */
export function useUpdateAgreement(schoolId: string) {
  const queryClient = useQueryClient()
  return useMoneyMutation<Agreement, Error, { agreementId: string; data: UpdateAgreementDto }>({
    mutationFn: ({ agreementId, data }) => updateAgreement(schoolId, agreementId, data),
    onSuccess: (result, { agreementId }) => {
      queryClient.invalidateQueries({ queryKey: agreementKeys.lists(schoolId) })
      for (const id of new Set([agreementId, result.id])) {
        queryClient.invalidateQueries({ queryKey: agreementKeys.detail(schoolId, id) })
        queryClient.invalidateQueries({ queryKey: agreementKeys.versions(schoolId, id) })
      }
      // Children added or taken out: their agreement summaries (account page, clash check) change too.
      queryClient.invalidateQueries({ queryKey: [...agreementKeys.all, 'student-summary', schoolId] })
    },
  })
}

/**
 * Every agreement of the school, drained page by page, with the server's
 * counts from the first page. The Agreements page counts its band and chips
 * from this until the backend sends a summary (edforge#1486). It sits under
 * the list key, so every agreement mutation refreshes it.
 */
export function useSchoolAgreements(schoolId: string) {
  return useQuery({
    queryKey: [...agreementKeys.lists(schoolId), 'whole-school'] as const,
    queryFn: async () => {
      let summary: AgreementListSummary | undefined
      const items = await drainPages(
        async (cursor) => {
          const page = await getAgreements(schoolId, { limit: 50, ...(cursor ? { cursor } : {}) })
          if (!summary && page.summary) summary = page.summary
          return page
        },
        { maxPages: 60, keyOf: (a) => a.id },
      )
      return { items: items as AgreementListItem[], summary }
    },
    enabled: !!schoolId,
    staleTime: 60 * 1000,
  })
}
