import { describe, it, expect, beforeEach } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
import { LegacyDataTable } from '../DataTable'
import type { ColumnDef } from '@tanstack/react-table'

interface PaymentRow {
  id: string
  receiptNumber: string
  studentName?: string
  invoiceNumber?: string
  amount: number
}

const columns: ColumnDef<PaymentRow, unknown>[] = [
  { accessorKey: 'receiptNumber', header: 'Receipt' },
  { accessorKey: 'studentName', header: 'Student' },
  { accessorKey: 'invoiceNumber', header: 'Invoice #' },
  { accessorKey: 'amount', header: 'Amount' },
]

// Newest first, as Payments lists them. Row 0 is a previous-balance payment:
// no studentName, no invoiceNumber.
const PAYMENTS: PaymentRow[] = [
  { id: 'p4', receiptNumber: 'RCP-0004', amount: 1200 },
  { id: 'p3', receiptNumber: 'RCP-0003', studentName: 'Bikash Thapa', invoiceNumber: 'INV-2083-0101', amount: 500 },
  { id: 'p2', receiptNumber: 'RCP-0002', studentName: 'Sunita Rai', invoiceNumber: 'INV-2083-0102', amount: 700 },
]

function renderTable(data: PaymentRow[]) {
  return render(
    <LegacyDataTable<PaymentRow>
      columns={columns}
      data={data}
      getRowId={(r) => r.id}
      pagination={{ pageSize: 20 }}
      searchPlaceholder="Search"
    />,
  )
}

const bodyRows = (c: HTMLElement) => Array.from(c.querySelectorAll('tbody tr')).filter((tr) => tr.querySelectorAll('td').length > 1)

describe('LegacyDataTable global search: column eligibility does not depend on the first row', () => {
  beforeEach(() => localStorage.clear())

  it('finds a student name when the first row has none', () => {
    const { container, getByPlaceholderText } = renderTable(PAYMENTS)
    fireEvent.change(getByPlaceholderText('Search'), { target: { value: 'thapa' } })
    const rows = bodyRows(container)
    expect(rows).toHaveLength(1)
    expect(rows[0].textContent).toContain('Bikash Thapa')
  })

  it('finds an invoice number when the first row has none', () => {
    const { container, getByPlaceholderText } = renderTable(PAYMENTS)
    fireEvent.change(getByPlaceholderText('Search'), { target: { value: 'INV-2083-0102' } })
    const rows = bodyRows(container)
    expect(rows).toHaveLength(1)
    expect(rows[0].textContent).toContain('Sunita Rai')
  })

  it('still searches numeric columns and leaves blank rows out of name matches', () => {
    const { container, getByPlaceholderText } = renderTable(PAYMENTS)
    fireEvent.change(getByPlaceholderText('Search'), { target: { value: '1200' } })
    expect(bodyRows(container).map((r) => r.textContent)).toEqual([expect.stringContaining('RCP-0004')])
  })
})
