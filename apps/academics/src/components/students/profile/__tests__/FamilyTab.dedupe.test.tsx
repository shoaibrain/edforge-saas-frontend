import { describe, it, expect } from 'vitest'
import { groupGuardianRows } from '../FamilyTab'

const base = { firstName: 'Sita', lastName: 'Rai', email: 'sita@example.com', phone: '9800000000' }

describe('groupGuardianRows', () => {
  it('merges the same person listed under two relations into one row', () => {
    const rows = groupGuardianRows([
      { ...base, guardianId: 'g1', relationship: 'father', isPrimary: true },
      { ...base, guardianId: 'g2', relationship: 'guardian', isPrimary: false },
    ] as never)
    expect(rows).toHaveLength(1)
    expect(rows[0].relationships).toEqual(['father', 'guardian'])
    expect(rows[0].guardian.isPrimary).toBe(true)
  })

  it('keeps different people apart', () => {
    const rows = groupGuardianRows([
      { ...base, guardianId: 'g1', relationship: 'father' },
      { firstName: 'Ram', lastName: 'Rai', email: 'ram@example.com', guardianId: 'g3', relationship: 'mother' },
    ] as never)
    expect(rows).toHaveLength(2)
  })
})
