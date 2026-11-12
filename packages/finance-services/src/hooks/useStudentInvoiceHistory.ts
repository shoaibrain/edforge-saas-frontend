/**
 * Every invoice one student has at one school, newest first, read to its end.
 *
 * The student account page filters and counts these on the client, so it
 * needs the whole list: counting a loaded page would report "Paid · 3" for a
 * student with thirty. A student's invoices number in the dozens.
 *
 * Kept to `schoolId` here as well as on the server: an older backend returns
 * the student's invoices from every school in the tenant.
 */

import { useQuery } from '@tanstack/react-query'
import type { Invoice } from '@edforge/types'
import { getInvoices } from '../services/invoices.service'
import { drainPages } from '../utils/drain-pages'
import { paymentKeys } from './usePayments'

const PAGE_SIZE = 100
const MAX_PAGES = 20

export async function loadStudentInvoiceHistory(
  schoolId: string,
  studentId: string,
): Promise<Invoice[]> {
  const invoices = await drainPages(
    (cursor) => getInvoices(schoolId, { studentId, limit: PAGE_SIZE, cursor }),
    { maxPages: MAX_PAGES, keyOf: (invoice: Invoice) => invoice.id },
  )
  return invoices.filter((invoice) => !invoice.schoolId || invoice.schoolId === schoolId)
}

export function useStudentInvoiceHistory(schoolId: string, studentId: string | null) {
  return useQuery({
    queryKey: [...paymentKeys.all, 'studentInvoiceHistory', schoolId, studentId ?? ''] as const,
    queryFn: () => loadStudentInvoiceHistory(schoolId, studentId!),
    enabled: !!schoolId && !!studentId,
    staleTime: 30 * 1000,
  })
}
