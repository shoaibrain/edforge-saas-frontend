import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
}))

import { apiGet, apiPost } from '@edforge/api-client'
import { getStudentBillableFees, isUnsupportedRoute, previewInvoice } from '../services/billing-resolution.service'

const mockGet = vi.mocked(apiGet)
const mockPost = vi.mocked(apiPost)
const httpError = (status: number, message?: string) => Object.assign(new Error('http'), { response: { status, data: { message } } })

describe('billing resolution routes', () => {
  beforeEach(() => vi.clearAllMocks())

  it('asks for one student’s billable fees for a year and period', async () => {
    mockGet.mockResolvedValueOnce({ fees: [] })
    await getStudentBillableFees('sch-1', 'stu-1', { academicYear: '2083', billingPeriod: 'First Term' })
    expect(mockGet).toHaveBeenCalledWith('/finance/schools/sch-1/students/stu-1/billable-fees', {
      academicYear: '2083',
      billingPeriod: 'First Term',
    })
  })

  it('dry-runs an invoice with the same body as generate', async () => {
    mockPost.mockResolvedValueOnce({ lines: [], blockers: [], subtotal: 0, discountTotal: 0, taxTotal: 0, total: 0 })
    const dto = { studentId: 's', academicYear: 'y', feeStructureIds: ['f'], dueDate: '2026-12-01' }
    await previewInvoice('sch-1', dto)
    expect(mockPost).toHaveBeenCalledWith('/finance/schools/sch-1/invoices/preview', dto, { meta: { gracefulDegradation: true } })
  })

  it('reads a backend without these routes as null, not an error', async () => {
    mockGet.mockRejectedValueOnce(httpError(404))
    mockPost.mockRejectedValueOnce(httpError(403, 'Missing Authentication Token'))
    expect(await getStudentBillableFees('s', 'st', { academicYear: 'y' })).toBeNull()
    expect(await previewInvoice('s', { studentId: 's', academicYear: 'y', feeStructureIds: ['f'], dueDate: 'd' })).toBeNull()
  })

  it('still surfaces real failures', async () => {
    mockGet.mockRejectedValueOnce(httpError(500))
    await expect(getStudentBillableFees('s', 'st', { academicYear: 'y' })).rejects.toThrow()
    expect(isUnsupportedRoute(httpError(403, 'Forbidden'))).toBe(false)
  })
})
