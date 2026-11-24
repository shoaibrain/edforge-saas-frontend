/**
 * useInvoiceNumbers — invoice numbers for a handful of invoice ids, such as
 * the invoices a credit note went to. One invoice read per id, cached with
 * the invoice detail, so an apply's invalidation refreshes it too. An id
 * that cannot be read stays undefined.
 */

import { useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'
import { getInvoice } from '../services/invoices.service'
import { paymentKeys } from './usePayments'

export function useInvoiceNumbers(schoolId: string, invoiceIds: readonly string[]): Record<string, string | undefined> {
  const ids = useMemo(
    () => Array.from(new Set(invoiceIds.filter(Boolean))).sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invoiceIds.join('|')],
  )
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: paymentKeys.invoice(schoolId, id),
      queryFn: () => getInvoice(schoolId, id),
      enabled: !!schoolId,
      staleTime: 30 * 1000,
      retry: false,
    })),
  })
  return useMemo(() => {
    const out: Record<string, string | undefined> = {}
    ids.forEach((id, i) => {
      out[id] = results[i]?.data?.invoiceNumber
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, results.map((r) => r.data?.invoiceNumber).join('|')])
}
