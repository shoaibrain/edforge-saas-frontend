/**
 * A finance download leaves nothing behind: the link is gone and no timer is
 * waiting. A delayed cleanup used to run after a test had closed, and CI failed
 * with "ReferenceError: document is not defined".
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider, notifyManager } from '@tanstack/react-query'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(), api: { get: vi.fn() } }))

import { api } from '@edforge/api-client'
import {
  useDownloadInvoicePdf,
  useDownloadReceiptPdf,
  useDownloadStatementPdf,
  useExportInvoicesCsv,
  useExportPaymentsCsv,
} from '../hooks/usePayments'
import { downloadBlob } from '../utils/download-blob'

type Download = () => { mutateAsync: (vars: unknown) => Promise<unknown> }

const DOWNLOADS: [string, Download, unknown, RegExp][] = [
  ['statement PDF', useDownloadStatementPdf as unknown as Download, { schoolId: 's', accountId: 'acc-1', studentName: 'Test Pupil' }, /^statement-Test-Pupil\.pdf$/],
  ['receipt PDF', useDownloadReceiptPdf as unknown as Download, { schoolId: 's', paymentId: 'pmt-1', receiptNumber: 'RCT-1' }, /^RCT-1\.pdf$/],
  ['invoice PDF', useDownloadInvoicePdf as unknown as Download, { schoolId: 's', invoiceId: 'inv-1', invoiceNumber: 'INV-1' }, /^INV-1\.pdf$/],
  ['invoices CSV', useExportInvoicesCsv as unknown as Download, 's', /^invoices-s-\d{4}-\d{2}-\d{2}\.csv$/],
  ['payments CSV', useExportPaymentsCsv as unknown as Download, 's', /^payments-s-\d{4}-\d{2}-\d{2}\.csv$/],
]

function wrapper() {
  // An infinite gcTime keeps the query cache's own timer out of the count.
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('finance file downloads clean up at once', () => {
  // React Query batches its own notifications on a timer; a microtask keeps them out of the count.
  beforeAll(() => notifyManager.setScheduler((run) => queueMicrotask(run)))
  afterAll(() => notifyManager.setScheduler((run) => setTimeout(run, 0)))

  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(api.get).mockResolvedValue({ data: new Blob(['file']) })
    URL.createObjectURL ??= () => ''
    URL.revokeObjectURL ??= () => undefined
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it.each(DOWNLOADS)('%s: saves the file, then leaves no link and no timer', async (_name, useDownload, vars, filename) => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-url')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const clicked: { download: string; href: string | null; attached: boolean; revoked: number }[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ download: this.download, href: this.getAttribute('href'), attached: this.isConnected, revoked: revoke.mock.calls.length })
    })
    const { result } = renderHook(useDownload, { wrapper: wrapper() })

    await act(async () => {
      await result.current.mutateAsync(vars)
    })

    // The click happened on an attached link, before the URL was released.
    expect(clicked).toEqual([{ download: expect.stringMatching(filename), href: 'blob:test-url', attached: true, revoked: 0 }])
    expect(document.querySelector('a[download]')).toBeNull()
    expect(revoke.mock.calls).toEqual([['blob:test-url']])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('still cleans up, and passes the error on, when the click throws', () => {
    URL.createObjectURL ??= () => ''
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-url')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(() => downloadBlob(new Blob(['file']), 'a.pdf')).toThrow('blocked')
    expect(document.querySelector('a[download]')).toBeNull()
    expect(revoke.mock.calls).toEqual([['blob:test-url']])
    expect(vi.getTimerCount()).toBe(0)
  })
})
