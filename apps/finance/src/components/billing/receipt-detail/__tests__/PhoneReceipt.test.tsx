/**
 * A receipt on a phone (#717 spec §5.2): the amount in words, how it was
 * paid, what it went to, and Share first in the bottom bar.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import en from '@edforge/i18n/locales/en/payments.json'
import type { Receipt } from '@edforge/types'

const h = vi.hoisted(() => ({ share: vi.fn(), pdf: vi.fn(), navigate: vi.fn() }))

vi.mock('@edforge/finance-services', () => ({ useDownloadReceiptPdf: () => ({ mutate: h.pdf, isPending: false }) }))
vi.mock('../../../../lib/share-receipt', () => ({ useShareReceipt: () => ({ mutate: h.share, isPending: false }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const text = parent[leaf] as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

import { PhoneReceipt } from '../PhoneReceipt'

const realMatchMedia = window.matchMedia
beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
})
afterAll(() => {
  window.matchMedia = realMatchMedia
})

const receipt = {
  receiptNumber: 'RCP-9', paymentId: 'pay-9', invoiceNumber: 'INV-1', transactionId: 'pay-9', studentName: 'Asha Thakur', studentId: 'stu-1',
  schoolName: 'Test School', paidDate: '2026-11-20', amount: 8000, currency: 'NPR', gateway: 'cash', gatewayDisplayName: 'Cash',
  lineItems: [{ description: 'Tuition · Kartik', amount: 4000, taxAmount: 0, total: 4000 }, { description: 'Tuition · Mangsir', amount: 4000, taxAmount: 0, total: 4000 }],
  subtotal: 8000, taxTotal: 0, discountTotal: 0, grandTotal: 8000, taxBreakdown: { taxableAmount: 8000, taxAmount: 0 }, paidBy: 'Front desk',
} as unknown as Receipt

beforeEach(() => {
  h.share.mockReset()
  h.pdf.mockReset()
})

describe('PhoneReceipt', () => {
  it('shows the amount in words, how it was paid and what it covered, with no table', () => {
    render(<PhoneReceipt receipt={receipt} shape={{ kind: 'invoice', invoiceId: 'inv-1' }} status="completed" schoolId="s-1" back={{ label: 'Payments' }} format={(n) => `NPR ${n.toLocaleString('en-IN')}`} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Receipt RCP-9' })).toBeTruthy()
    expect(screen.getByText('NPR 8,000')).toBeTruthy()
    expect(screen.getByText(/eight thousand/i)).toBeTruthy()
    expect(screen.getByText('Tuition · Kartik')).toBeTruthy()
    expect(screen.getByText('Front desk')).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
  })

  it('shares first, downloads second', () => {
    render(<PhoneReceipt receipt={receipt} shape={{ kind: 'invoice', invoiceId: 'inv-1' }} status="completed" schoolId="s-1" back={{ label: 'Payments' }} format={(n) => `NPR ${n}`} />)
    fireEvent.click(screen.getByRole('button', { name: 'Share receipt' }))
    expect(h.share).toHaveBeenCalledWith(expect.objectContaining({ paymentId: 'pay-9', schoolId: 's-1', receiptNumber: 'RCP-9' }), expect.anything())
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    expect(h.pdf).toHaveBeenCalledWith({ schoolId: 's-1', paymentId: 'pay-9', receiptNumber: 'RCP-9' })
  })

  it('a voided receipt says so', () => {
    render(<PhoneReceipt receipt={receipt} shape={{ kind: 'invoice', invoiceId: 'inv-1' }} status="cancelled" schoolId="s-1" back={{ label: 'Payments' }} format={(n) => `NPR ${n}`} />)
    expect(screen.getByText('Voided')).toBeTruthy()
  })
})
