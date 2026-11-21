import { describe, it, expect, vi } from 'vitest'

/**
 * Route-shape guard: the family summary is
 * GET /finance/schools/:schoolId/families/:familyId/summary (FB-5.3,
 * billing:view). A wrong path is a 403 from API Gateway at runtime.
 */
vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(() => Promise.resolve({ members: [] })), apiPost: vi.fn() }))

import { apiGet } from '@edforge/api-client'
import { getFamilySummary } from '../services/payments.service'

describe('getFamilySummary', () => {
  it('reads the family summary at the school-scoped families path', async () => {
    await getFamilySummary('sch-1', 'fam-1')
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/finance/schools/sch-1/families/fam-1/summary')
  })
})
