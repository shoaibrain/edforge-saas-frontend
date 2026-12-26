/**
 * The reads behind a parent's Fees. The bills are read child by child into the
 * same cache as Today and the frame's figure (SiblingBills does the reading);
 * the server lists no payments for a family, so receipts come bill by bill.
 */
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useQueries, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import type { Invoice } from '@edforge/types'
import { flattenFinancePages, getInvoicePayments, paymentKeys, type FinancePaginatedResponse } from '@edforge/finance-services'
import { paidOn, receiptsOf, type ReceiptRow } from './model'

/** The bills whose payments are read before All is asked for: a year of monthly bills. */
const RECEIPT_BILLS = 12

export interface FamilyBills {
  /** Each child's bills, once every child's are read in full. */
  byChild?: ReadonlyMap<string, readonly Invoice[]>
  failed: boolean
  /** When the oldest of the reads came in. */
  asOf?: number
}

export function useFamilyBills(schoolId: string, studentIds: readonly string[]): FamilyBills & { retry: () => void } {
  const client = useQueryClient()
  const subscribe = useCallback((changed: () => void) => client.getQueryCache().subscribe(changed), [client])
  const ids = studentIds.join()
  const keyOf = useCallback((studentId: string) => paymentKeys.invoiceList(schoolId, { studentId }), [schoolId])
  // A primitive stamp of the reads, so the store's snapshot is stable between changes.
  const stamp = useSyncExternalStore(subscribe, () =>
    studentIds.map((id) => {
      const state = client.getQueryState(keyOf(id))
      return `${state?.dataUpdatedAt ?? 0}:${state?.errorUpdatedAt ?? 0}:${state?.status ?? ''}`
    }).join('|'))

  const read = useMemo<FamilyBills>(() => {
    const byChild = new Map<string, readonly Invoice[]>()
    let failed = false
    let asOf: number | undefined
    for (const id of ids ? ids.split(',') : []) {
      const state = client.getQueryState<InfiniteData<FinancePaginatedResponse<Invoice>>>(keyOf(id))
      if (state?.error) failed = true
      const data = state?.data
      if (!data || data.pages.at(-1)?.hasMore) continue
      byChild.set(id, flattenFinancePages(data))
      asOf = Math.min(asOf ?? state.dataUpdatedAt, state.dataUpdatedAt)
    }
    const all = !!ids && byChild.size === ids.split(',').length
    return { byChild: all ? byChild : undefined, failed, asOf }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the stamp changes when any of the reads does
  }, [stamp, ids, keyOf, client])

  const retry = () => void client.refetchQueries({ queryKey: paymentKeys.all, type: 'active' })
  return { ...read, retry }
}

export function useFamilyReceipts(schoolId: string, byChild: FamilyBills['byChild'], all: boolean) {
  const paid = [...(byChild ?? [])]
    .flatMap(([studentId, invoices]) => paidOn(invoices).map((invoice) => ({ studentId, invoice })))
    .sort((a, b) => b.invoice.dueDate.localeCompare(a.invoice.dueDate))
  const bills = all ? paid : paid.slice(0, RECEIPT_BILLS)
  const reads = useQueries({
    queries: bills.map(({ invoice }) => ({
      queryKey: paymentKeys.invoicePayments(schoolId, invoice.id),
      queryFn: () => getInvoicePayments(schoolId, invoice.id),
      staleTime: 30_000,
    })),
  })
  const rows: ReceiptRow[] = receiptsOf(reads.map((r, i) => ({ studentId: bills[i].studentId, payments: r.data ?? [] })))
  return {
    rows,
    /** Paid bills not read yet, so there may be older receipts. */
    more: paid.length > bills.length,
    isLoading: !byChild || reads.some((r) => r.isLoading),
    isError: reads.some((r) => r.isError),
    retry: () => reads.forEach((r) => r.isError && void r.refetch()),
  }
}
