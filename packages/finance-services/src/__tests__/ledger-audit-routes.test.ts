/**
 * FIN-4.9: audit query and display-name lookup hit the backend routes the
 * contract names (backend PR #799 / #803; identity GET /users/:id/display-name).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiGet = vi.fn()
vi.mock('@edforge/api-client', () => ({ apiGet: (...args: unknown[]) => apiGet(...args) }))

import { getLedgerAudit, auditShares, type LedgerAuditEntry } from '../services/ledger-audit.service'
import { getUserDisplayName } from '../services/user-names.service'
import { isUserId } from '../hooks/useUserDisplayNames'

beforeEach(() => apiGet.mockReset())

describe('ledger audit service', () => {
  it('GETs the school audit route with subject, limit and cursor', async () => {
    apiGet.mockResolvedValue({ items: [], hasMore: false })
    await getLedgerAudit('s-1', { entityType: 'INVOICE', entityId: 'i-1', limit: 20, cursor: 'c1' })
    expect(apiGet).toHaveBeenCalledWith('/finance/schools/s-1/audit', {
      entityType: 'INVOICE',
      entityId: 'i-1',
      limit: 20,
      cursor: 'c1',
    })
  })

  it('omits an absent cursor', async () => {
    apiGet.mockResolvedValue({ items: [], hasMore: false })
    await getLedgerAudit('s-1', { entityType: 'PAYMENT', entityId: 'p-1' })
    expect(apiGet.mock.calls[0][1]).toEqual({ entityType: 'PAYMENT', entityId: 'p-1' })
  })

  it('reads a page without items as empty, so the card never sees undefined rows', async () => {
    apiGet.mockResolvedValue({})
    await expect(getLedgerAudit('s-1', { entityType: 'INVOICE', entityId: 'i-1' })).resolves.toEqual({
      items: [],
      hasMore: false,
      lastEvaluatedKey: undefined,
    })
  })

  it('reads well-formed shares and ignores anything else', () => {
    const entry = {
      after: { shares: [{ studentId: 's-a', amount: 10 }, { studentId: 5 }, null, 'x'] },
    } as unknown as LedgerAuditEntry
    expect(auditShares(entry)).toEqual([{ studentId: 's-a', amount: 10 }])
    expect(auditShares({} as LedgerAuditEntry)).toEqual([])
  })
})

describe('display names', () => {
  it('GETs the narrow display-name route', async () => {
    apiGet.mockResolvedValue({ userId: 'u', displayName: 'Sita Sharma' })
    await expect(getUserDisplayName('3f2504e0-4f89-41d3-9a0c-0305e82c3301')).resolves.toBe('Sita Sharma')
    expect(apiGet).toHaveBeenCalledWith('/users/3f2504e0-4f89-41d3-9a0c-0305e82c3301/display-name')
  })

  it('returns null when the user has no name', async () => {
    apiGet.mockResolvedValue({ userId: 'u', displayName: null })
    await expect(getUserDisplayName('u')).resolves.toBeNull()
  })

  it('only treats UUIDs as user ids (older rows stored a name)', () => {
    expect(isUserId('3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBe(true)
    expect(isUserId('Operator One')).toBe(false)
    expect(isUserId(undefined)).toBe(false)
  })
})
