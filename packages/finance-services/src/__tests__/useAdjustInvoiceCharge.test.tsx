/** FIN-5.9 review: a failed adjustment still re-reads the invoice (a lost answer may have landed). */
import { describe, it, expect, vi } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiPost: vi.fn(async () => {
    throw { response: { status: 504 } }
  }),
}))

import { useAdjustInvoiceCharge, paymentKeys } from '../hooks/usePayments'
import { ledgerAuditKeys } from '../hooks/useLedgerAudit'

describe('useAdjustInvoiceCharge', () => {
  it('invalidates the invoice, ledgers, family open invoices and the audit on failure too', async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    const spy = vi.spyOn(client, 'invalidateQueries')
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useAdjustInvoiceCharge('s-1'), { wrapper })
    await act(async () => {
      await result.current
        .mutateAsync({ invoiceId: 'i-1', data: { amount: 100, reason: 'r', idempotencyKey: 'k' } })
        .catch(() => undefined)
    })
    const keys = spy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey))
    expect(keys).toContain(JSON.stringify(paymentKeys.invoice('s-1', 'i-1')))
    expect(keys).toContain(JSON.stringify([...paymentKeys.all, 'ledger', 's-1']))
    expect(keys).toContain(JSON.stringify([...paymentKeys.all, 'family-open-invoices', 's-1']))
    expect(keys).toContain(JSON.stringify(ledgerAuditKeys.all))
  })
})
