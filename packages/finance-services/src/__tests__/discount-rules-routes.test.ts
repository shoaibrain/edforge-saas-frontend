/** Discount rules (#630): the exact routes, params and bodies of the five discount-rule calls. */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiGet = vi.fn()
const apiPost = vi.fn()
const apiPatch = vi.fn()
const apiDelete = vi.fn()
vi.mock('@edforge/api-client', () => ({
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: (...args: unknown[]) => apiPost(...args),
  apiPatch: (...args: unknown[]) => apiPatch(...args),
  apiDelete: (...args: unknown[]) => apiDelete(...args),
}))

import { createDiscountRule, deleteDiscountRule, getDiscountRule, getDiscountRules, updateDiscountRule } from '../services/discount-rules.service'

beforeEach(() => {
  apiGet.mockReset()
  apiPost.mockReset()
  apiPatch.mockReset()
  apiDelete.mockReset()
})

describe('discount rules service routes', () => {
  it('lists with academicYearId, isActive, limit and cursor only, dropping empty filters', async () => {
    apiGet.mockResolvedValue({ items: [{ id: 'dr-1' }], lastEvaluatedKey: 'next', hasMore: true })
    const page = await getDiscountRules('s-1', { academicYearId: 'y-1', isActive: true, limit: 100, cursor: 'c-1' })
    expect(apiGet).toHaveBeenCalledWith('/finance/schools/s-1/discount-rules', { academicYearId: 'y-1', isActive: true, limit: 100, cursor: 'c-1' })
    expect(page).toEqual({ items: [{ id: 'dr-1' }], lastEvaluatedKey: 'next', hasMore: true })

    apiGet.mockResolvedValue({ items: [], hasMore: false })
    await getDiscountRules('s-1', { academicYearId: undefined, limit: 100 })
    expect(apiGet).toHaveBeenLastCalledWith('/finance/schools/s-1/discount-rules', { limit: 100 })
  })

  it('reads one rule by id', async () => {
    apiGet.mockResolvedValue({ id: 'dr-1' })
    await getDiscountRule('s-1', 'dr-1')
    expect(apiGet).toHaveBeenCalledWith('/finance/schools/s-1/discount-rules/dr-1')
  })

  it('creates with the body as given and no idempotency key', async () => {
    apiPost.mockResolvedValue({ id: 'dr-1' })
    const body = {
      name: 'Sibling discount',
      academicYearId: 'y-1',
      type: 'percentage' as const,
      value: 10,
      applicableFeeTypes: ['tuition' as const],
      condition: { type: 'sibling' as const, minSiblings: 2 },
      priority: 0,
    }
    await createDiscountRule('s-1', body)
    expect(apiPost).toHaveBeenCalledWith('/finance/schools/s-1/discount-rules', body)
    expect(apiPost.mock.calls[0]).toHaveLength(2)
  })

  it('updates with PATCH on the rule', async () => {
    apiPatch.mockResolvedValue({ id: 'dr-1' })
    await updateDiscountRule('s-1', 'dr-1', { priority: 5, maxDiscountAmount: null })
    expect(apiPatch).toHaveBeenCalledWith('/finance/schools/s-1/discount-rules/dr-1', { priority: 5, maxDiscountAmount: null })
  })

  it('deletes with DELETE on the rule and returns the rule the server sends back', async () => {
    apiDelete.mockResolvedValue({ id: 'dr-1', isActive: false })
    const rule = await deleteDiscountRule('s-1', 'dr-1')
    expect(apiDelete).toHaveBeenCalledWith('/finance/schools/s-1/discount-rules/dr-1')
    expect(rule).toEqual({ id: 'dr-1', isActive: false })
  })
})
