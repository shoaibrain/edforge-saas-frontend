/**
 * Take a payment's header (cash in the drawer, payments today, last at) and
 * the "already paid today" warning read one page of the latest completed
 * payments, never the school's whole payment history.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const h = vi.hoisted(() => ({ recent: undefined as unknown, history: vi.fn() }))

vi.mock('@edforge/finance-services', () => ({
  useFamiliesMembers: () => [],
  useFeeStructures: () => ({ data: [] }),
  useInvoice: () => ({ data: undefined }),
  useRecentPayments: () => ({ data: h.recent }),
  useRecordManualPayment: () => ({ mutateAsync: vi.fn() }),
  useSchoolFamilies: () => ({ data: [] }),
  useSchoolPaymentHistory: h.history,
  useStudentFamily: () => ({ data: undefined, isLoading: false }),
  useStudentsPayables: () => [],
}))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))

import { useTakePayment } from '../useTakePayment'

const pay = (id: string, day: string, amount: number, gateway = 'cash', extra: Record<string, unknown> = {}) => ({ id, amount, gateway, status: 'completed', paidAt: day, createdAt: `${day}T04:${id.length}0:00Z`, refunds: [], ...extra })

beforeEach(() => {
  h.history.mockReset()
})

describe('Take a payment: today', () => {
  it('counts today from the latest payments: cash in the drawer, how many, the last one', () => {
    h.recent = {
      items: [
        pay('c', '2026-11-22', 2500),
        pay('b', '2026-11-22', 1200, 'bank_transfer', { createdAt: '2026-11-22T03:00:00Z' }),
        pay('a', '2026-11-21', 9000),
      ],
      hasMore: true,
    }
    const { result } = renderHook(() => useTakePayment('s', { studentId: 's1', studentName: 'Aahil' }))
    expect(result.current.drawer.inDrawer).toBe(2500)
    expect(result.current.todayCount).toBe(2)
    expect(result.current.lastAt).toBe('2026-11-22T04:10:00Z')
    expect(result.current.todayPartial).toBe(false)
    expect(h.history).not.toHaveBeenCalled()
  })

  it('says there may be more when today fills the whole page', () => {
    h.recent = { items: [pay('c', '2026-11-22', 2500), pay('b', '2026-11-22', 1200)], hasMore: true }
    const { result } = renderHook(() => useTakePayment('s', {}))
    expect(result.current.todayPartial).toBe(true)
  })

  it('warns when one of these children already paid today', () => {
    h.recent = { items: [pay('c', '2026-11-22', 2500, 'cash', { targets: [{ kind: 'invoice', invoiceId: 'i1', invoiceNumber: 'INV-1', studentId: 's1', studentName: 'Aahil', amount: 2500 }] })], hasMore: false }
    const { result } = renderHook(() => useTakePayment('s', { studentId: 's1', studentName: 'Aahil' }))
    expect(result.current.paidToday?.id).toBe('c')
  })
})
