import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
}))

import { apiGet } from '@edforge/api-client'
import { loadStudentPayables } from '../hooks/useStudentPayables'

const mockApiGet = vi.mocked(apiGet)

const invoice = (id: string, status: string, amountDue: number, dueDate: string) => ({
  id,
  invoiceNumber: id.toUpperCase(),
  studentId: 'stu-1',
  status,
  amountDue,
  dueDate,
})

/** Routes the two endpoints; `invoicePages` are served in order. */
function serve(invoicePages: unknown[], accounts: unknown) {
  let page = 0
  mockApiGet.mockImplementation(async (url: string) =>
    url.endsWith('/student-accounts') ? accounts : invoicePages[page++],
  )
}

describe('loadStudentPayables', () => {
  beforeEach(() => vi.clearAllMocks())

  it('reads the invoice list to its end, not just the first page', async () => {
    serve(
      [
        { items: [invoice('new', 'issued', 4100, '2026-10-15')], hasMore: true, lastEvaluatedKey: 'c2' },
        { items: [invoice('old', 'overdue', 4100, '2026-09-15')], hasMore: false },
      ],
      { items: [] },
    )

    const result = await loadStudentPayables('sch-1', 'stu-1')

    // Oldest due first: the older invoice was on the SECOND page.
    expect(result.openInvoices.map((i) => i.id)).toEqual(['old', 'new'])
    expect(mockApiGet).toHaveBeenCalledWith('/finance/schools/sch-1/invoices', {
      studentId: 'stu-1',
      limit: 100,
      cursor: 'c2',
    })
  })

  it('keeps only invoices that can take a payment', async () => {
    serve(
      [
        {
          items: [
            invoice('draft', 'draft', 100, '2026-01-01'),
            invoice('paid', 'paid', 0, '2026-01-02'),
            invoice('cancelled', 'cancelled', 100, '2026-01-03'),
            invoice('part', 'partially_paid', 50, '2026-01-04'),
            invoice('settled', 'issued', 0, '2026-01-05'),
          ],
          hasMore: false,
        },
      ],
      { items: [] },
    )

    const result = await loadStudentPayables('sch-1', 'stu-1')
    expect(result.openInvoices.map((i) => i.id)).toEqual(['part'])
  })

  it('reports what is left of the previous balance, from the account looked up by student', async () => {
    serve([{ items: [], hasMore: false }], {
      items: [{ studentId: 'stu-1', openingBalance: 22550, openingBalanceRemaining: 20000 }],
    })

    const result = await loadStudentPayables('sch-1', 'stu-1')

    expect(result.previousBalanceRemaining).toBe(20000)
    expect(mockApiGet).toHaveBeenCalledWith('/finance/schools/sch-1/student-accounts', { studentId: 'stu-1' })
  })

  it('a student with no billing account or no previous balance has none remaining', async () => {
    serve([{ items: [], hasMore: false }], { items: [] })
    expect((await loadStudentPayables('sch-1', 'stu-1')).previousBalanceRemaining).toBe(0)

    serve([{ items: [], hasMore: false }], { items: [{ studentId: 'stu-1', balance: 500 }] })
    expect((await loadStudentPayables('sch-1', 'stu-1')).previousBalanceRemaining).toBe(0)
  })

  it('fails as a whole when a page fails: never a partial list of what is owed', async () => {
    mockApiGet.mockImplementation(async (url: string) => {
      if (url.endsWith('/student-accounts')) return { items: [] }
      throw new Error('network')
    })
    await expect(loadStudentPayables('sch-1', 'stu-1')).rejects.toThrow('network')
  })
})
