/** With no internet the header keeps its buttons, and none of them does anything. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { Invoice } from '@edforge/types'

vi.mock('@edforge/finance-services', () => ({ useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false, isError: false }) }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))
vi.mock('../../../shared', () => ({
  FinanceWordMark: () => null,
  ActionsMenu: ({ items }: { items: { label: string; disabled?: boolean }[] }) => (
    <>{items.map((item) => <button key={item.label} disabled={item.disabled}>{item.label}</button>)}</>
  ),
}))

import { InvoiceDetailHeader } from '../InvoiceDetailHeader'

afterEach(cleanup)

describe.each(['draft', 'issued'] as const)('InvoiceDetailHeader offline, %s bill', (status) => {
  it('turns every button off', () => {
    const invoice = { id: 'inv-1', invoiceNumber: 'INV-0001', status, academicYear: '2026-27', amountDue: 450 } as Invoice
    render(
      <InvoiceDetailHeader invoice={invoice} schoolId="s-1" offline onIssue={vi.fn()} issuePending={false} onCancel={vi.fn()} onRecordPayment={vi.fn()} onSendReminder={vi.fn()} onAdjustCharge={vi.fn()} onApplyCreditNote={vi.fn()} />,
    )
    const buttons = screen.getAllByRole<HTMLButtonElement>('button')
    expect(buttons.length).toBeGreaterThan(2)
    expect(buttons.filter((button) => !button.disabled && button.getAttribute('aria-disabled') !== 'true')).toEqual([])
  })
})
