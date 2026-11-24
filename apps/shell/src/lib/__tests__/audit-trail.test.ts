/**
 * Audit trail URL filters and the school-day range sent to the server.
 */
import { describe, expect, it } from 'vitest'
import { dayRangeInstants, personFilter, schoolDayStart, validateAuditSearch } from '../audit-trail'
import { schoolsWithRole } from '../school-roles'

describe('validateAuditSearch', () => {
  it('keeps known values and drops the rest', () => {
    expect(validateAuditSearch({ tab: 'academics', school: 'school-hill', person: 'user:user-a', from: '2026-11-01', to: '2026-11-24' })).toEqual({
      tab: 'academics',
      school: 'school-hill',
      person: 'user:user-a',
      from: '2026-11-01',
      to: '2026-11-24',
    })
    expect(validateAuditSearch({ tab: 'people', school: '', person: 'someone', from: '1 Nov', to: 20261124 })).toStrictEqual({
      tab: undefined,
      school: undefined,
      person: undefined,
      from: undefined,
      to: undefined,
    })
  })
})

describe('personFilter', () => {
  it('turns the person into the matching query field', () => {
    expect(personFilter('user:user-a')).toEqual({ userId: 'user-a' })
    expect(personFilter('staff:staff-a')).toEqual({ staffId: 'staff-a' })
    expect(personFilter('student:student-a')).toEqual({ studentId: 'student-a' })
    expect(personFilter(undefined)).toEqual({})
  })
})

describe('school day range', () => {
  it('starts a school day at midnight in the school zone', () => {
    expect(schoolDayStart('2026-11-01', 'Asia/Kathmandu').toISOString()).toBe('2026-10-31T18:15:00.000Z')
    expect(schoolDayStart('2026-03-08', 'America/New_York').toISOString()).toBe('2026-03-08T05:00:00.000Z')
    expect(schoolDayStart('2026-11-01').toISOString()).toBe('2026-11-01T00:00:00.000Z')
  })

  it('includes the whole last day', () => {
    expect(dayRangeInstants({ from: '2026-11-01', to: '2026-11-24' }, 'Asia/Kathmandu')).toEqual({
      from: '2026-10-31T18:15:00.000Z',
      to: '2026-11-24T18:14:59.999Z',
    })
    expect(dayRangeInstants({}, 'Asia/Kathmandu')).toEqual({})
  })
})

describe('schoolsWithRole', () => {
  it('reads the primary role and every other role held at a school', () => {
    const user = { assignments: { 'school-a': 'Principal' as const, 'school-b': 'Teacher' as const }, schoolRoles: { 'school-b': ['Teacher' as const, 'Principal' as const] } }
    expect(schoolsWithRole(user, 'Principal').sort()).toEqual(['school-a', 'school-b'])
    expect(schoolsWithRole(user, 'Accountant')).toEqual([])
    expect(schoolsWithRole(null, 'Principal')).toEqual([])
  })
})
