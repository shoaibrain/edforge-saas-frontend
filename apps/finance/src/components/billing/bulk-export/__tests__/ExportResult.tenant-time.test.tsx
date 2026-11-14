/**
 * FIN-8.6: the export's completion time is the tenant's clock and zone.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { FinanceJobRow } from '@edforge/finance-services'
import { ExportResult } from '../ExportResult'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.time ? `${k}:${o.time}` : k),
  }),
}))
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

afterEach(cleanup)

const job: FinanceJobRow = {
  jobId: 'job-1',
  schoolId: 's-1',
  jobType: 'bulk_invoice_pdf_export',
  status: 'succeeded',
  counters: { requested: 1, succeeded: 1, failed: 0, skipped: 0 },
  outputFormat: 'zip',
  output: { zipUrl: 'https://example.invalid/b.zip', urlExpiresAt: '2099-01-01T00:00:00Z' },
  startedAt: '2026-06-01T09:59:30Z',
  completedAt: '2026-06-01T10:00:00Z',
  createdAt: '2026-06-01T09:59:00Z',
  updatedAt: '2026-06-01T10:00:00Z',
}

describe('ExportResult completion time (FIN-8.6)', () => {
  it('shows completedAt in the tenant zone and 24h clock', () => {
    render(<ExportResult job={job} rows={[]} docType="invoice" onRetryFailed={vi.fn()} retryPending={false} />)
    // 10:00 UTC is 15:45 in Kathmandu.
    expect(screen.getByText(/asyncJobs\.pdfExportShared\.completedAt:15:45/)).toBeTruthy()
  })
})
