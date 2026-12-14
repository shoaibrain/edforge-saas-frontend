import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * S4-08 (#872): `GET …/invoices/totals` takes the list's filters and the
 * month axis; a status list goes as one comma list, on the list read too.
 */

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(() => Promise.resolve({ items: [], hasMore: false })),
}))

import { apiGet } from '@edforge/api-client'
import { getInvoiceTotals, getInvoices, getInvoicesDue } from '../services/invoices.service'

const mockApiGet = vi.mocked(apiGet)

describe('invoice totals route', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends the filters it is given, the status list as one comma list, and nothing empty', async () => {
    await getInvoiceTotals('sch-1', { academicYear: '2083', status: ['issued', 'partially_paid', 'overdue'], gradeLevel: undefined, search: '', monthBy: 'issued', dueFrom: '2026-11-01', dueTo: '2026-11-30' })
    expect(mockApiGet).toHaveBeenCalledWith('/finance/schools/sch-1/invoices/totals', {
      academicYear: '2083',
      status: 'issued,partially_paid,overdue',
      monthBy: 'issued',
      dueFrom: '2026-11-01',
      dueTo: '2026-11-30',
    })
  })

  it('asks for open money by due date over a range (edforge#1766)', async () => {
    await getInvoicesDue('sch-1', { from: '2026-11-01', to: '2026-11-30' })
    expect(mockApiGet).toHaveBeenCalledWith('/finance/schools/sch-1/invoices/totals', { by: 'dueDate', from: '2026-11-01', to: '2026-11-30' })
  })

  it('the list read sends a status list as one comma list and one status as it is', async () => {
    await getInvoices('sch-1', { academicYear: '2083', status: ['issued', 'overdue'], limit: 50 })
    expect(mockApiGet).toHaveBeenLastCalledWith('/finance/schools/sch-1/invoices', { academicYear: '2083', status: 'issued,overdue', limit: 50 })
    await getInvoices('sch-1', { academicYear: '2083', status: 'paid' })
    expect(mockApiGet).toHaveBeenLastCalledWith('/finance/schools/sch-1/invoices', { academicYear: '2083', status: 'paid' })
  })
})
