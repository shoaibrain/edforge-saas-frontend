/**
 * A payment whose answer was lost may have been recorded. Leaving the counter
 * (or reloading) must not let the same money go again under a new key.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'

const h = vi.hoisted(() => ({ record: vi.fn() }))
const invoice = { id: 'inv-1', invoiceNumber: 'INV-1', studentId: 's1', studentName: 'Asha', amountDue: 2000, grandTotal: 2000, dueDate: '2026-12-01', status: 'issued', lineItems: [] }

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ formatWhole: (n: number) => `Rs ${n}` }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ calendarSystem: 'gregorian', currency: 'NPR' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-12-06', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../hooks/useSchoolArchetype', () => ({ useSchoolArchetype: () => 'generic' }))
vi.mock('@edforge/config/carried-name', () => ({ useCarriedName: () => undefined }))
vi.mock('@edforge/abac', () => ({ useFinanceFlag: () => false }))
const payables = [{ data: { openInvoices: [invoice], previousBalanceRemaining: 0, account: undefined }, isLoading: false, isError: false, dataUpdatedAt: 1, refetch: vi.fn() }]
const none = { data: undefined, isLoading: false, isError: false }
vi.mock('@edforge/finance-services', () => ({
  useInvoice: () => none,
  useSchoolFamilies: () => none,
  useStudentFamily: () => none,
  useFamiliesMembers: () => [],
  useStudentsPayables: (_s: string, ids: string[]) => (ids.length ? payables : []),
  useFeeStructures: () => ({ data: [] }),
  usePaymentsSummary: () => none,
  usePayerPayments: () => none,
  useRecordManualPayment: () => ({ mutateAsync: h.record }),
}))

import { useTakePayment } from '../useTakePayment'

const counter = () => renderHook(() => useTakePayment('sch-1', { studentId: 's1' } as never))
const take = async (view: ReturnType<typeof counter>) => {
  act(() => view.result.current.setReceived('500'))
  await act(() => view.result.current.submit())
}
const sentKeys = () => new Set(h.record.mock.calls.map(([dto]) => dto.idempotencyKey))

beforeEach(() => {
  sessionStorage.clear()
  h.record.mockReset().mockRejectedValue(new Error('Network Error'))
})
afterEach(cleanup)

describe('the counter after a lost answer', () => {
  it('does not say the payment was not recorded', async () => {
    const view = counter()
    await take(view)
    expect(view.result.current.error).not.toBe('takePayment.failed')
  })

  it('left and opened again, never sends the same money under a new key', async () => {
    const first = counter()
    await take(first)
    first.unmount()
    await take(counter())
    expect(sentKeys().size).toBe(1)
  })

  it('a refused payment is not held', async () => {
    h.record.mockRejectedValue(Object.assign(new Error('no'), { response: { status: 400, data: { code: 'X' } } }))
    const view = counter()
    await take(view)
    await take(view)
    expect(h.record).toHaveBeenCalledTimes(2)
  })
})
