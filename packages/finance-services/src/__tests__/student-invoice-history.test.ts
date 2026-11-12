import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
}))

import { apiGet } from '@edforge/api-client'
import { loadStudentInvoiceHistory } from '../hooks/useStudentInvoiceHistory'
import { paymentKeys } from '../hooks/usePayments'

const mockApiGet = vi.mocked(apiGet)

const invoice = (id: string, schoolId: string) => ({ id, invoiceNumber: id.toUpperCase(), studentId: 'stu-1', schoolId })

describe('loadStudentInvoiceHistory', () => {
  beforeEach(() => vi.clearAllMocks())

  it("reads every page of the student's invoices, keeping this school's", async () => {
    const pages = [
      { items: [invoice('a', 'school-a'), invoice('elsewhere', 'school-b')], hasMore: true, lastEvaluatedKey: 'c2' },
      { items: [invoice('b', 'school-a')], hasMore: false },
    ]
    let page = 0
    mockApiGet.mockImplementation(async () => pages[page++])

    const invoices = await loadStudentInvoiceHistory('school-a', 'stu-1')

    expect(invoices.map((i) => i.id)).toEqual(['a', 'b'])
    expect(mockApiGet).toHaveBeenNthCalledWith(1, '/finance/schools/school-a/invoices', {
      studentId: 'stu-1',
      limit: 100,
      cursor: undefined,
    })
    expect(mockApiGet).toHaveBeenNthCalledWith(2, '/finance/schools/school-a/invoices', {
      studentId: 'stu-1',
      limit: 100,
      cursor: 'c2',
    })
  })
})

describe("a student's invoice keys", () => {
  it("sit under the school's invoices, so issuing or cancelling an invoice refreshes them", () => {
    const invoices = [...paymentKeys.invoices('school-a')]
    expect(paymentKeys.studentInvoiceHistory('school-a', 'stu-1').slice(0, invoices.length)).toEqual(invoices)
    expect(paymentKeys.studentPayables('school-a', 'stu-1').slice(0, invoices.length)).toEqual(invoices)
  })
})
