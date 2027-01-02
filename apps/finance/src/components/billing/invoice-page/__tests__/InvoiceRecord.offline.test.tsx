/** Print and share with no connection: the kept copy of the paper, or nothing. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type * as Ui from '@edforge/ui'
import type { Invoice } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'

type Job = { onPress: () => void; enabled?: boolean }
const h = vi.hoisted(() => ({
  online: false,
  kept: undefined as Blob | undefined,
  saved: [] as unknown[][],
  shared: [] as { kept?: Blob }[],
  jobs: {} as Record<string, { onPress: () => void; enabled?: boolean }>,
}))

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }))
vi.mock('@edforge/config/dock-place', () => ({
  useFramePage: () => {},
  useDockPlace: (place: { jobs: Record<string, Job> }) => {
    h.jobs = place.jobs
  },
}))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<typeof Ui>()), useOnlineStatus: () => h.online, useIsPhone: () => true }))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: String, formatWhole: String }) }))
vi.mock('@edforge/finance-services', () => ({
  useDownloadInvoicePdf: () => ({ mutate: vi.fn() }),
  usePaperDelivery: () => ({ data: undefined }),
  useStudentAccountsInfinite: () => ({ items: [] }),
  useChildReach: () => () => 'unknown',
  useUserDisplayNames: () => ({}),
}))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2027-02-10' }))
vi.mock('../../invoice-detail/useInvoiceEvents', () => ({ useInvoiceEvents: () => [] }))
vi.mock('../InvoicePaper', () => ({ InvoicePaper: () => null }))
vi.mock('../../../../lib/share-receipt', () => ({
  useShareInvoice: () => ({ mutate: (vars: { kept?: Blob }) => h.shared.push(vars) }),
  savePdfCopy: (...args: unknown[]) => h.saved.push(args),
}))
vi.mock('../../../../lib/useKeptInvoicePdf', () => ({ useKeptInvoicePdf: () => ({ data: h.kept, isError: false, keep: vi.fn() }) }))

import { InvoiceRecord } from '../InvoiceRecord'

const invoice = { id: 'i1', invoiceNumber: 'INV-2026-0398', studentId: 'st1', studentName: 'Amelia Adams', status: 'issued', grandTotal: 100, amountDue: 100, amountPaid: 0, lineItems: [] } as unknown as Invoice
const show = () =>
  render(
    <InvoiceRecord
      schoolId="s1"
      invoice={invoice}
      payments={[]}
      settings={{ currency: 'USD', timezone: 'America/Denver', calendarSystem: 'gregorian' } as ResolvedSettings}
      voidRequest={{ waiting: undefined, principal: '', asker: undefined, deciding: false } as never}
      jobs={[]}
    />,
  )

beforeEach(() => Object.assign(h, { online: false, kept: undefined, saved: [], shared: [], jobs: {} }))
afterEach(cleanup)

describe('invoice paper with no connection', () => {
  it('turns print and share off when no copy was kept', () => {
    show()
    expect(h.jobs['invoicePage.print']!.enabled).toBe(false)
    expect(screen.getByRole('button', { name: 'invoicePage.shareInvoice' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('invoicePage.offlineDetail')
  })

  it('prints and shares the kept copy, and says so', () => {
    h.kept = new Blob(['%PDF'], { type: 'application/pdf' })
    show()
    expect(h.jobs['invoicePage.print']!.enabled).toBe(true)
    h.jobs['invoicePage.print']!.onPress()
    expect(h.saved).toEqual([[h.kept, 'INV-2026-0398.pdf']])
    fireEvent.click(screen.getByRole('button', { name: 'invoicePage.shareInvoice' }))
    expect(h.shared.at(-1)?.kept).toBe(h.kept)
    expect(screen.getByRole('status')).toHaveTextContent('invoicePage.offlineKept')
  })
})
