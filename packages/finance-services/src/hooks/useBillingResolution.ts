/**
 * The server's view of what will be billed (see billing-resolution.service).
 * A `null` result means this backend has no such route yet.
 */

import { useQuery } from '@tanstack/react-query'
import type { GenerateInvoiceDto } from '@edforge/types'
import { getStudentBillableFees, previewInvoice } from '../services/billing-resolution.service'
import { paymentKeys } from './usePayments'

export function useStudentBillableFees(
  schoolId: string,
  studentId: string | null,
  params: { academicYear: string; billingPeriod?: string },
) {
  return useQuery({
    queryKey: [
      ...paymentKeys.all,
      'billableFees',
      schoolId,
      studentId ?? '',
      params.academicYear,
      params.billingPeriod ?? '',
    ] as const,
    queryFn: () => getStudentBillableFees(schoolId, studentId!, params),
    enabled: !!schoolId && !!studentId && !!params.academicYear,
    staleTime: 30 * 1000,
    placeholderData: (previous) => previous,
  })
}

/**
 * A dry run of the invoice the page would generate. Keyed by the whole
 * request, so every change asks again; the previous answer stays on screen,
 * marked stale, until the new one arrives.
 */
export function useInvoicePreview(
  schoolId: string,
  dto: (GenerateInvoiceDto & { overrideAgreement?: boolean }) | null,
) {
  return useQuery({
    queryKey: [...paymentKeys.all, 'invoicePreview', schoolId, dto ? JSON.stringify(dto) : ''] as const,
    queryFn: () => previewInvoice(schoolId, dto!),
    enabled: !!schoolId && !!dto,
    staleTime: 15 * 1000,
    placeholderData: (previous) => previous,
  })
}
