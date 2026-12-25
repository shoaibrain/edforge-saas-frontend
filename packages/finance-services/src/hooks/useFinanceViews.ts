/**
 * Hooks for the edforge#1768 read views and actions. Reads default to `enabled: false`: pass
 * `enabled: useFinanceFlag('finS6Contracts')` so the live API never sees the new parameters.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { agreementKeys } from './useAgreements'
import { feeStructureKeys } from './useFeeStructures'
import { paymentKeys } from './usePayments'
import { useFinancePaginatedQuery } from './useFinancePaginatedQuery'
import {
  closeDrawer,
  copyFeeYear,
  endAgreement,
  getAccountFamilies,
  getAgreementsSummary,
  getDrawerCloses,
  getFeeCleanup,
  getFeeDuplicates,
  getInvoicesForecast,
  getInvoicesUnbilled,
  previewAgreement,
  type AccountFamily,
  type CopyYearRequest,
} from '../services/finance-views.service'
import type { EndAgreementDto } from '@edforge/types'

const views = (schoolId: string, ...rest: unknown[]) => ['finance-views', schoolId, ...rest] as const
const read = (enabled: boolean | undefined, schoolId: string) => ({ enabled: !!schoolId && (enabled ?? false), staleTime: 60_000 })

export function useAccountFamilies(schoolId: string, options: { enabled?: boolean } = {}) {
  return useFinancePaginatedQuery<AccountFamily>({
    queryKey: views(schoolId, 'families'),
    queryFn: (params) => getAccountFamilies(schoolId, params),
    limit: 50,
    enabled: !!schoolId && (options.enabled ?? false),
    staleTime: 60_000,
  })
}

export function useFeeDuplicates(schoolId: string, year: { academicYear?: string; academicYearId?: string }, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: views(schoolId, 'duplicates', year), queryFn: () => getFeeDuplicates(schoolId, year), ...read(options.enabled, schoolId) })
}

export function useFeeCleanup(schoolId: string, year: { academicYear?: string; academicYearId?: string }, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: views(schoolId, 'cleanup', year), queryFn: () => getFeeCleanup(schoolId, year), ...read(options.enabled, schoolId) })
}

export function useInvoicesUnbilled(schoolId: string, params: { period: string; academicYear?: string }, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: views(schoolId, 'unbilled', params), queryFn: () => getInvoicesUnbilled(schoolId, params), ...read(options.enabled, schoolId) })
}

export function useInvoicesForecast(schoolId: string, range: { from: string; to: string }, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: views(schoolId, 'forecast', range), queryFn: () => getInvoicesForecast(schoolId, range), ...read(options.enabled, schoolId) })
}

export function useAgreementsSummary(schoolId: string, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: views(schoolId, 'agreements-summary'), queryFn: () => getAgreementsSummary(schoolId), ...read(options.enabled, schoolId) })
}

export function usePreviewAgreement(schoolId: string) {
  return useMutation({ networkMode: 'always', mutationFn: (body: Record<string, unknown>) => previewAgreement(schoolId, body) })
}

export function useDrawerCloses(schoolId: string, day: string, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: views(schoolId, 'drawer', day), queryFn: () => getDrawerCloses(schoolId, day), ...read(options.enabled && !!day, schoolId) })
}

export function useCloseDrawer(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: (body: { day: string; countedCash: number; note?: string }) => closeDrawer(schoolId, body),
    onSuccess: (_closed, { day }) => queryClient.invalidateQueries({ queryKey: views(schoolId, 'drawer', day) }),
  })
}

export function useCopyFeeYear(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: (body: CopyYearRequest) => copyFeeYear(schoolId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: feeStructureKeys.all }),
  })
}

export function useEndAgreement(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ agreementId, data }: { agreementId: string; data: EndAgreementDto }) => endAgreement(schoolId, agreementId, data),
    onSuccess: (_result, { agreementId }) => {
      queryClient.invalidateQueries({ queryKey: agreementKeys.lists(schoolId) })
      queryClient.invalidateQueries({ queryKey: agreementKeys.detail(schoolId, agreementId) })
      queryClient.invalidateQueries({ queryKey: agreementKeys.versions(schoolId, agreementId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
    },
  })
}
