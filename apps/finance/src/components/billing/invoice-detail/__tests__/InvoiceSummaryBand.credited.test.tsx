/** FIN-5.9: the summary band says by how much the charge was reduced. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { Invoice } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.amount ? `${k}:${o.amount}` : k),
  }),
}))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-06-01' }))

import { InvoiceSummaryBand } from '../InvoiceSummaryBand'

const settings = { timezone: 'Asia/Kathmandu', dateFormat: 'DD/MM/YYYY', calendarSystem: 'gregorian', locale: 'en-US' } as unknown as ResolvedSettings
const invoice = (over: Partial<Invoice>) =>
  ({ id: 'i', status: 'issued', grandTotal: 5000, amountPaid: 1000, amountDue: 3500, dueDate: '2026-07-01', lineItems: [{}], ...over }) as unknown as Invoice

afterEach(cleanup)

describe('InvoiceSummaryBand amountCredited', () => {
  it('shows the reduction under the total when the charge was lowered', () => {
    render(<InvoiceSummaryBand invoice={invoice({ amountCredited: 500 })} payments={[]} settings={settings} format={(n) => `Rs ${n}`} />)
    expect(screen.getByText('invoiceDetail.band.chargeReduced:Rs 500')).toBeTruthy()
  })

  it('reads an absent amountCredited as no reduction', () => {
    render(<InvoiceSummaryBand invoice={invoice({})} payments={[]} settings={settings} format={(n) => `Rs ${n}`} />)
    expect(screen.queryByText(/chargeReduced/)).toBeNull()
  })
})
