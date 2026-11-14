/**
 * FIN-8.6: the override time on the provenance card is the tenant's date
 * format, time zone and clock, not the device's.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type { Invoice } from '@edforge/types'
import { InvoiceProvenanceCard } from '../InvoiceProvenanceCard'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}))
vi.mock('@edforge/archetype', () => ({ UuidBadge: () => null }))
vi.mock('../../../shared', () => ({ BillingSourceChip: () => null }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({
    currency: 'NPR',
    timezone: 'Asia/Kathmandu',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '24h',
    calendarSystem: 'gregorian',
    enableDualDateDisplay: false,
    numberFormat: 'international',
    locale: 'en-US',
    weekStartsOn: 'sunday',
  }),
}))
vi.mock('@edforge/finance-services', () => ({
  useInvoiceProvenance: () => ({
    data: {
      lines: [],
      overrides: [
        {
          agreementId: 'agr-1',
          agreementTitle: 'Sibling plan',
          requestedFeeStructureIds: ['fs-1'],
          bypassedAt: '2026-06-01T10:00:00Z',
        },
      ],
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))

afterEach(cleanup)

describe('InvoiceProvenanceCard override time (FIN-8.6)', () => {
  it('shows bypassedAt in the tenant format, zone and 24h clock', () => {
    render(<InvoiceProvenanceCard schoolId="s-1" invoice={{ id: 'inv-1' } as Invoice} format={(n) => String(n)} />)
    fireEvent.click(screen.getByRole('button', { name: /invoiceDetail.provenance.howCalculated/ }))
    // 10:00 UTC on 1 June is 15:45 in Kathmandu.
    expect(screen.getByText('01/06/2026, 15:45')).toBeTruthy()
  })
})
