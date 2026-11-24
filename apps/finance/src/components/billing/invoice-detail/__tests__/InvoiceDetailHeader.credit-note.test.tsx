/** Invoice detail (#630): "Apply a credit note" sits in More actions only when the page offers it. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import type { Invoice } from '@edforge/types'

vi.mock('@edforge/finance-services', () => ({ useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false, isError: false }) }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))

import { InvoiceDetailHeader } from '../InvoiceDetailHeader'

const invoice = { id: 'inv-1', invoiceNumber: 'INV-0001', status: 'issued', studentId: 'st-1', studentName: 'Asha Rai', academicYear: '2083', amountDue: 2500 } as Invoice
const renderHeader = (onApplyCreditNote?: () => void) =>
  render(
    <InvoiceDetailHeader invoice={invoice} schoolId="s-1" onIssue={vi.fn()} issuePending={false} onCancel={vi.fn()} onRecordPayment={vi.fn()} onSendReminder={vi.fn()} onApplyCreditNote={onApplyCreditNote} />,
  )

afterEach(cleanup)

describe('InvoiceDetailHeader credit note action', () => {
  it('offers Apply a credit note and calls it', () => {
    const apply = vi.fn()
    renderHeader(apply)
    fireEvent.click(screen.getByRole('button', { name: 'invoiceDetail.actions.moreActions' }))
    fireEvent.click(screen.getByText('invoiceDetail.actions.applyCreditNote'))
    expect(apply).toHaveBeenCalled()
  })

  it('leaves it out when the page does not offer it', () => {
    renderHeader()
    fireEvent.click(screen.getByRole('button', { name: 'invoiceDetail.actions.moreActions' }))
    expect(screen.queryByText('invoiceDetail.actions.applyCreditNote')).toBeNull()
  })
})
