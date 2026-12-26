import { describe, expect, it } from 'vitest'
import type { RollCallSheetResponseDto } from '@aibrains/shared-types'
import { tonightOf } from '../overview'

const resident = (studentId: string, extra = {}) => ({ studentId, residencyId: studentId, roomId: 'r', bed: '1', ...extra })
const sheet = (version: number, residents: unknown[]) => ({ version, takenAt: '2027-02-10T20:05:00Z', residents }) as unknown as RollCallSheetResponseDto

describe('tonightOf', () => {
  it('counts who is in, away and missing', () => {
    const t = tonightOf(sheet(1, [resident('a', { mark: 'present' }), resident('b', { mark: 'absent' }), resident('c', { leave: { leaveId: 'p', status: 'out' } })]))
    expect(t).toMatchObject({ done: true, in: 1, missing: 1, away: 1 })
  })

  it('is not done until it is saved and everyone is marked', () => {
    expect(tonightOf(sheet(0, [resident('a')])).done).toBe(false)
    expect(tonightOf(sheet(1, [resident('a', { mark: 'present' }), resident('b')])).done).toBe(false)
  })
})
