/** Paid by / Received by in the payment quick look appear only when the server names them (edforge#1766, #916). */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { Payment } from '@edforge/types'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@edforge/finance-services', () => ({ useDownloadReceiptPdf: () => ({ mutate: vi.fn(), isPending: false, isError: false }) }))
vi.mock('@edforge/ui', () => ({
  PdfAction: () => null,
  cn: (...a: unknown[]) => a.filter(Boolean).join(' '),
  QuickLookPanel: ({ top, children }: { top: React.ReactNode; children: React.ReactNode }) => <div>{top}{children}</div>,
  QuickLookBlock: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  QuickLookLine: ({ label, value }: { label: string; value: string }) => <p>{label}={value}</p>,
}))

const { PaymentQuickLook } = await import('../PaymentQuickLook')

const base = { id: 'p1', invoiceId: 'i1', amount: 500, gateway: 'cash', status: 'completed', paidAt: '2026-11-20', createdAt: '2026-11-20T05:00:00Z', refunds: [], metadata: {}, receiptNumber: 'R-1', invoiceNumber: 'INV-1' } as unknown as Payment

const props = (payment: Payment) => ({
  payment, schoolId: 's1', calendar: 'ad' as const, lang: 'en' as const, timeZone: 'Asia/Kathmandu', money: (n: number) => `Rs ${n}`, who: 'Asha',
  twinReceipt: null, onClose: vi.fn(), returnFocus: vi.fn(), onOpenReceipt: vi.fn(), onSend: vi.fn(), onRefund: vi.fn(), onVoid: vi.fn(),
})

describe('PaymentQuickLook names', () => {
  it('shows who paid and who took the payment when the server sends them', () => {
    render(<PaymentQuickLook {...props({ ...base, payerName: 'Ram Thapa', createdByName: 'Sita Accountant' })} />)
    expect(screen.getByText('paymentsMonth.quick.paidBy=Ram Thapa')).toBeTruthy()
    expect(screen.getByText('paymentsMonth.quick.receivedBy=Sita Accountant')).toBeTruthy()
  })

  it('draws neither row on an older server', () => {
    render(<PaymentQuickLook {...props(base)} />)
    expect(screen.queryByText(/quick\.paidBy/)).toBeNull()
    expect(screen.queryByText(/quick\.receivedBy/)).toBeNull()
  })
})
