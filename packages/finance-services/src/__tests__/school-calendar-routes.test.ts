/** Route-shape guards: the finance remote reads terms and families from identity and academics. */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiGet = vi.fn()
vi.mock('@edforge/api-client', () => ({ apiGet: (...args: unknown[]) => apiGet(...args) }))

import { getFamilyMembers, getGradingPeriods, listFamilies } from '../services/school-calendar.service'

beforeEach(() => apiGet.mockReset())

describe('school calendar routes', () => {
  it('reads grading periods from the identity academic-year route, either shape', async () => {
    apiGet.mockResolvedValueOnce([{ termId: 't1' }])
    expect(await getGradingPeriods('s-1', 'y-1')).toEqual([{ termId: 't1' }])
    expect(apiGet).toHaveBeenCalledWith('/schools/s-1/academic-years/y-1/grading-periods')
    apiGet.mockResolvedValueOnce({ items: [{ termId: 't2' }] })
    expect(await getGradingPeriods('s-1', 'y-1')).toEqual([{ termId: 't2' }])
  })

  it('leaves out removed grading periods', async () => {
    apiGet.mockResolvedValueOnce({ items: [{ termId: 't1' }, { termId: 't2', isActive: false }] })
    expect(await getGradingPeriods('s-1', 'y-1')).toEqual([{ termId: 't1' }])
  })

  it('lists families from the academics route with limit and cursor', async () => {
    apiGet.mockResolvedValueOnce({ items: [{ id: 'f1' }], hasMore: true, lastEvaluatedKey: 'c2' })
    const page = await listFamilies('s-1', { limit: 100, cursor: 'c1' })
    expect(apiGet).toHaveBeenCalledWith('/academics/schools/s-1/families', { limit: 100, cursor: 'c1' })
    expect(page).toEqual({ items: [{ id: 'f1' }], hasMore: true, lastEvaluatedKey: 'c2' })
  })

  it('omits empty paging params and tolerates an empty body', async () => {
    apiGet.mockResolvedValueOnce(undefined)
    expect(await listFamilies('s-1')).toEqual({ items: [], hasMore: false, lastEvaluatedKey: undefined })
    expect(apiGet).toHaveBeenCalledWith('/academics/schools/s-1/families', {})
  })

  it("reads a family's members from the academics route, either shape", async () => {
    apiGet.mockResolvedValueOnce({ items: [{ studentId: 'a' }] })
    expect(await getFamilyMembers('s-1', 'f-1')).toEqual([{ studentId: 'a' }])
    expect(apiGet).toHaveBeenCalledWith('/academics/schools/s-1/families/f-1/members')
    apiGet.mockResolvedValueOnce([{ studentId: 'b' }])
    expect(await getFamilyMembers('s-1', 'f-1')).toEqual([{ studentId: 'b' }])
  })
})

import { financeYearKeys } from '../hooks/useFinanceYear'
import { paymentKeys } from '../hooks/usePayments'

describe('finance year keys', () => {
  it('sit under the keys existing mutations invalidate', () => {
    expect(financeYearKeys.invoices('s-1', '2083').slice(0, 3)).toEqual([...paymentKeys.invoices('s-1')])
    expect(financeYearKeys.payments('s-1')[0]).toBe(paymentKeys.all[0])
  })
})
