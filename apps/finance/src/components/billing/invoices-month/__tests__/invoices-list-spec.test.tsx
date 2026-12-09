/**
 * The Invoices ListSpec (S8-04): one declaration read as table columns on
 * tablet and desktop and as card slots on a phone.
 */
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { cardSlots } from '@edforge/ui'
import type { Invoice } from '@edforge/types'
import { INVOICE_SORT_COLUMN, invoiceColumns, invoicesListSpec } from '../invoices-list-spec'

const t = (key: string) => key
const inv = { id: 'i1', invoiceNumber: 'INV-1', studentId: 's1', studentName: 'Sita Rai', status: 'issued', grandTotal: 900, amountPaid: 0, amountDue: 900, dueDate: '2026-11-18', lineItems: [] } as unknown as Invoice
const spec = invoicesListSpec({
  t,
  money: (n) => `NPR ${n}`,
  calendar: 'ad',
  lang: 'en',
  schoolToday: '2026-11-20',
  gradeLabel: () => '',
  signals: { repeats: new Map(), test: new Set(), extraCopies: new Set() } as never,
  onOpen: () => {},
  phoneLine: () => 'INV-1 · due November 18',
  phoneBalance: () => 'NPR 900 · 2 days late',
  empty: 'No invoices',
})

describe('invoices ListSpec', () => {
  it('declares the list once, searched on the server', () => {
    expect(spec.id).toBe('finance.invoices')
    expect(spec.rowHref(inv)).toBe('/finance/invoices/i1')
    expect(spec.search).toEqual({ server: true, minChars: 2 })
  })

  it('the table has six columns; Paid is tablet-hidden priority 3 and Quick look drops it', () => {
    expect(invoiceColumns(spec, false).map((f) => f.id)).toEqual(['invoice', 'student', 'paid', 'owed', 'due', 'status'])
    expect(invoiceColumns(spec, false).find((f) => f.id === 'paid')?.priority).toBe(3)
    expect(invoiceColumns(spec, true).map((f) => f.id)).toEqual(['invoice', 'student', 'owed', 'due', 'status'])
    expect(INVOICE_SORT_COLUMN.late).toEqual({ id: 'due', dir: 'ascending' })
  })

  it('the phone card is the student, the invoice line and the balance', () => {
    const slots = cardSlots(spec.fields, inv)
    const { container } = render(
      <div>
        <b>{slots.title}</b>
        <i>{slots.meta}</i>
        <u>{slots.trailing}</u>
      </div>,
    )
    expect(container.querySelector('b')!.textContent).toBe('Sita Rai')
    expect(container.querySelector('i')!.textContent).toBe('INV-1 · due November 18')
    expect(container.querySelector('u')!.textContent).toBe('NPR 900 · 2 days late')
  })
})
