import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { knownHireDate } from '../roster'

// 00:01 on 1 December in Kathmandu, still 30 November in UTC.
const createdAt = '2026-11-30T18:16:00.000Z'

beforeEach(() => broadcastSchoolChange('school-1', 'active', { timezone: 'Asia/Kathmandu' } as never))
afterEach(() => resetSchoolContext())

describe('knownHireDate', () => {
  it('says nothing when the start date is only the day the record was made, at the school or in UTC', () => {
    expect(knownHireDate({ hireDate: '2026-12-01', createdAt })).toBeUndefined()
    expect(knownHireDate({ hireDate: '2026-11-30', createdAt })).toBeUndefined()
  })

  it('keeps any other start date', () => {
    expect(knownHireDate({ hireDate: '2026-08-17', createdAt })).toBe('2026-08-17')
  })
})
