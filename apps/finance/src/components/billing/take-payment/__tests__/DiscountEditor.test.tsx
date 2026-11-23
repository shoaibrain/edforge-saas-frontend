/**
 * The editor's "left to pay" takes off the invoice's reduction, tax included,
 * the same figure the owed row shows (preview walk on #585: a taxed tuition
 * line showed the pre-tax amount here while the row showed the right one).
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k) }),
}))

import { DiscountEditor } from '../DiscountEditor'
import type { OwedLine } from '../pay-model'

afterEach(cleanup)

const line: OwedLine = {
  key: 'inv-1',
  studentId: 's-1',
  kind: 'invoice',
  invoiceId: 'inv-1',
  invoiceNumber: 'INV-1',
  fee: 'Tuition',
  dueDate: '2026-12-20',
  owed: 63851.3,
  daysLate: 0,
  duplicate: false,
  partPaid: false,
  items: [{ id: 'tuition', description: 'Tuition', total: 50850, max: 45000, taxRate: 13 }],
}

const money = (n: number) => n.toFixed(2)

describe('DiscountEditor', () => {
  it('shows what is left after the reduction with its tax', () => {
    render(<DiscountEditor line={line} value={{ byItem: { tuition: 1000 }, reason: 'ok reason' }} onChange={vi.fn()} onDone={vi.fn()} money={money} />)
    const text = screen.getByText(/takePayment\.discount\.totalWithTax/).textContent ?? ''
    expect(text).toContain('"amount":"1000.00"')
    expect(text).toContain('"reduction":"1130.00"')
    expect(text).toContain('"left":"62721.30"')
  })

  it('keeps the plain message on an untaxed line', () => {
    const untaxed: OwedLine = { ...line, owed: 19999, items: [{ id: 'adm', description: 'Admission', total: 20000, max: 20000, taxRate: 0 }] }
    render(<DiscountEditor line={untaxed} value={{ byItem: { adm: 500 }, reason: 'ok reason' }} onChange={vi.fn()} onDone={vi.fn()} money={money} />)
    const text = screen.getByText(/takePayment\.discount\.total /).textContent ?? ''
    expect(text).toContain('"left":"19499.00"')
  })
})
