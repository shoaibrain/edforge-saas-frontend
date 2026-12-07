import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Route-shape guard for the student-account READ paths.
 *
 * `getStudentAccounts({ studentId })` is how the Academics opening-balance
 * editor resolves a student's account. It previously searched by name and
 * narrowed the returned page client-side, which silently failed above one
 * page of accounts — the backend then applied its name filter only to the rows it
 * already fetched, so a student outside the alphabetically-first page came
 * back empty and the editor hid itself. The backend answers `studentId`
 * with a single keyed GetItem, so this test pins that the param actually
 * reaches the wire; dropping it would reintroduce the page-scope bug
 * without any type error.
 *
 * `getStudentAccountSummary` backs the accounts-page header, which must
 * report school-wide totals rather than counting loaded rows.
 */

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(() => Promise.resolve({ items: [], hasMore: false })),
}))

import { apiGet } from '@edforge/api-client'
import {
  getStudentAccounts,
  getStudentAccountSummary,
} from '../services/invoices.service'

const mockApiGet = vi.mocked(apiGet)
const SCHOOL = 'sch-1'

describe('student-account read route shapes', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getStudentAccounts forwards studentId to the list endpoint', async () => {
    await getStudentAccounts(SCHOOL, { studentId: 'stu-late-alphabet' })

    expect(mockApiGet).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/student-accounts`,
      expect.objectContaining({ studentId: 'stu-late-alphabet' }),
    )
  })

  it('getStudentAccounts sends a name search as `search`', async () => {
    await getStudentAccounts(SCHOOL, { search: 'THAKUR' })

    expect(mockApiGet).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/student-accounts`,
      expect.objectContaining({ search: 'THAKUR' }),
    )
  })

  it('getStudentAccountSummary → GET /finance/schools/:schoolId/student-accounts/summary', async () => {
    mockApiGet.mockResolvedValueOnce({
      totalAccounts: 607,
      accountsWithBalance: 45,
      accountsFullyPaid: 1,
      totalOutstanding: 3910000,
      totalPaid: 5000,
      truncated: false,
    } as never)

    const summary = await getStudentAccountSummary(SCHOOL)

    expect(mockApiGet).toHaveBeenCalledWith(
      `/finance/schools/${SCHOOL}/student-accounts/summary`,
      undefined,
    )
    expect(summary.totalAccounts).toBe(607)
  })

  it('getStudentAccountSummary forwards enrollment=active (B-5)', async () => {
    mockApiGet.mockResolvedValueOnce({ totalAccounts: 272 } as never)
    await getStudentAccountSummary(SCHOOL, { enrollment: 'active' })
    expect(mockApiGet).toHaveBeenCalledWith(`/finance/schools/${SCHOOL}/student-accounts/summary`, { enrollment: 'active' })
  })
})
