/** FIN-5.9 review: the totals add up — a lowered charge has its own line. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { Invoice } from '@edforge/types'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-06-01' }))

import { InvoiceLineItemsCard } from '../InvoiceLineItemsCard'

const invoice = (over: Partial<Invoice>) =>
  ({ id: 'i', status: 'partially_paid', subtotal: 5000, grandTotal: 5000, amountPaid: 1000, amountDue: 3000, dueDate: '2026-07-01', lineItems: [], ...over }) as unknown as Invoice

afterEach(cleanup)

describe('InvoiceLineItemsCard credited line', () => {
  it('lists the reduction between paid and due, so 5,000 − 1,000 − 1,000 = 3,000 reads right', () => {
    render(<InvoiceLineItemsCard invoice={invoice({ amountCredited: 1000 })} format={(n) => `Rs ${n}`} />)
    const row = screen.getByTestId('line-items-credited')
    expect(row.textContent).toContain('summary.chargeReduced')
    expect(row.textContent).toContain('− Rs 1000')
  })

  it('has no such line when nothing was credited', () => {
    render(<InvoiceLineItemsCard invoice={invoice({ amountDue: 4000 })} format={(n) => `Rs ${n}`} />)
    expect(screen.queryByTestId('line-items-credited')).toBeNull()
  })
})
