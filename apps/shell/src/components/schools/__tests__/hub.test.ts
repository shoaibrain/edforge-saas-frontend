import { describe, expect, it } from 'vitest'
import type { School } from '@edforge/types'
import type { SchoolPulse } from '../../../hooks/useSchoolPulses'
import { associationFor, attendanceLine, districtsOf, groupTotals, isSchoolsHub, orderSchools, sharedProvince, shortNames } from '../hub'

const school = (id: string, name: string): School => ({ id, name, code: id, tenantId: 't', status: 'active', isActive: true })

function pulse(over: Partial<SchoolPulse> & { taken?: number; total?: number } = {}): SchoolPulse {
  const { taken = 2, total = 2, ...rest } = over
  const open = taken < total
  return {
    today: { status: 'ready', taken, total, rate: 90 },
    recorded: 10,
    students: { marked: taken * 10, enrolled: total * 10 },
    studentsInYear: total * 12,
    week: [],
    money: { collected: 50, billed: 100, rate: 50, late: 0 },
    moment: open ? { kind: 'attendance_open', taken, total, rate: 90 } : { kind: 'attendance_done', total, rate: 90 },
    settled: true,
    ...rest,
  }
}

describe('shortNames', () => {
  it('drops the words every school starts with', () => {
    expect(shortNames(['Suryodaya Montessori', 'Suryodaya Secondary School', 'Suryodaya Basic School'])).toEqual(['Montessori', 'Secondary School', 'Basic School'])
  })

  it('keeps a name whole when nothing is shared, or when it would be left empty', () => {
    expect(shortNames(['Golden Gate School', 'Scoggins Middle School'])).toEqual(['Golden Gate School', 'Scoggins Middle School'])
    expect(shortNames(['Suryodaya', 'Suryodaya Basic'])).toEqual(['Suryodaya', 'Basic'])
    expect(shortNames(['One School'])).toEqual(['One School'])
  })
})

describe('orderSchools', () => {
  const schools = [school('c', 'Charlie'), school('a', 'Alpha'), school('b', 'Bravo')]

  it('keeps name order until every school has answered', () => {
    expect(orderSchools(schools, { c: pulse({ taken: 0 }) }, false).map((s) => s.id)).toEqual(['a', 'b', 'c'])
  })

  it('puts the schools that need you first, then by name', () => {
    const pulses = { a: pulse(), b: pulse({ taken: 1 }), c: pulse({ taken: 0 }) }
    expect(orderSchools(schools, pulses, true).map((s) => s.id)).toEqual(['b', 'c', 'a'])
  })
})

describe('groupTotals', () => {
  it('adds the rows up', () => {
    const pulses = { a: pulse({ taken: 0, total: 6 }), b: pulse({ taken: 4, total: 10, money: { collected: 30, billed: 300, rate: 10, late: 0 } }) }
    expect(groupTotals(['a', 'b'], pulses, true)).toEqual({
      students: { total: 160, parts: [60, 100] },
      marked: { marked: 40, enrolled: 160 },
      classrooms: { taken: 4, total: 16 },
      fees: { collected: 80, billed: 400, rate: 20 },
      needs: 2,
    })
  })

  it('gives nothing until every school has answered', () => {
    const none = { students: null, marked: null, classrooms: null, fees: null, needs: null }
    expect(groupTotals(['a', 'b'], { a: pulse() }, true)).toEqual(none)
    expect(groupTotals(['a'], { a: pulse({ settled: false }) }, true)).toEqual(none)
  })

  it('leaves a figure out when one school cannot give it, never a smaller group', () => {
    const failed = pulse({ today: { status: 'failed', taken: 0, total: 0, rate: null } })
    const noMoney = pulse({ money: null })
    expect(groupTotals(['a', 'b'], { a: pulse(), b: failed }, true).classrooms).toBeNull()
    expect(groupTotals(['a', 'b'], { a: pulse(), b: noMoney }, true).fees).toBeNull()
    expect(groupTotals(['a'], { a: pulse() }, false).fees).toBeNull()
  })

  it('counts a school with no school today out of the classrooms, not as unknown', () => {
    const off = pulse({ today: { status: 'no_school', taken: 0, total: 0, rate: null }, moment: { kind: 'quiet' } })
    expect(groupTotals(['a', 'b'], { a: pulse({ taken: 1, total: 3 }), b: off }, true).classrooms).toEqual({ taken: 1, total: 3 })
  })
})

describe('groupTotals: students (S12-03)', () => {
  it('counts a school’s students from its classrooms when the day has no summary', () => {
    const pulses = { a: pulse({ total: 6 }), b: pulse({ total: 10, students: null }) }
    const totals = groupTotals(['a', 'b'], pulses, true)
    expect(totals.students).toEqual({ total: 180, parts: [60, 120] })
    expect(totals.marked).toBeNull()
  })

  it('gives no students when a school has neither count', () => {
    expect(groupTotals(['a'], { a: pulse({ students: null, studentsInYear: null }) }, true).students).toBeNull()
  })
})

describe('attendanceLine: the Today rule (S12-03, L-22)', () => {
  it('students marked and classrooms taken until every classroom is taken', () => {
    expect(attendanceLine(pulse({ taken: 4, total: 10, students: { marked: 113, enrolled: 272 } }))).toEqual({ kind: 'marked', marked: 113, enrolled: 272, taken: 4, total: 10 })
  })

  it('then the share present', () => {
    expect(attendanceLine(pulse({ taken: 8, total: 8 }))).toEqual({ kind: 'present', rate: 90, total: 8 })
  })

  it('only the classrooms without the day’s student counts', () => {
    expect(attendanceLine(pulse({ taken: 1, total: 3, students: null }))).toEqual({ kind: 'classrooms', taken: 1, total: 3 })
  })

  it('nothing for a day with no figures', () => {
    expect(attendanceLine(undefined)).toBeNull()
    expect(attendanceLine(pulse({ today: { status: 'loading', taken: 0, total: 0, rate: null } }))).toBeNull()
    expect(attendanceLine(pulse({ today: { status: 'no_school', taken: 0, total: 0, rate: null } }))).toBeNull()
    expect(attendanceLine(pulse({ taken: 0, total: 0 }))).toBeNull()
  })
})

describe('isSchoolsHub', () => {
  it('is /schools and below, nothing else', () => {
    expect(isSchoolsHub('/schools')).toBe(true)
    expect(isSchoolsHub('/schools/x')).toBe(true)
    expect(isSchoolsHub('/schoolsx')).toBe(false)
    expect(isSchoolsHub('/settings/organization/schools')).toBe(false)
  })
})

describe('districtsOf (S12-04, L-25)', () => {
  const at = (id: string, district?: string, province?: string): School => ({
    ...school(id, id),
    ...(district !== undefined || province !== undefined ? { address: { street1: '', city: '', state: '', postalCode: '', country: 'NPL', district, province } } : {}),
  })

  it('counts each district once, sorted, and is complete when every school has one', () => {
    expect(districtsOf([at('a', 'Lalitpur'), at('b', 'Kathmandu'), at('c', ' Lalitpur ')])).toEqual({ names: ['Kathmandu', 'Lalitpur'], complete: true })
  })

  it('is not complete when a school has no district or a blank one', () => {
    expect(districtsOf([at('a', 'Lalitpur'), at('b')])).toEqual({ names: ['Lalitpur'], complete: false })
    expect(districtsOf([at('a', 'Lalitpur'), at('b', '  ')]).complete).toBe(false)
    expect(districtsOf([]).complete).toBe(false)
  })

  it('names the province only when every school shares it', () => {
    expect(sharedProvince([at('a', 'X', 'Bagmati Province'), at('b', 'Y', 'Bagmati Province')])).toBe('Bagmati Province')
    expect(sharedProvince([at('a', 'X', 'Bagmati Province'), at('b', 'Y', 'Gandaki Province')])).toBeNull()
    expect(sharedProvince([at('a', 'X'), at('b', 'Y')])).toBeNull()
  })
})

describe('associationFor (S12-04, L-26)', () => {
  it('comes from the archetype alone', () => {
    expect(associationFor('PABSON')).toBe('PABSON')
    expect(associationFor('GENERIC')).toBeNull()
    expect(associationFor('NAIS_US')).toBeNull()
    expect(associationFor(null)).toBeNull()
    expect(associationFor(undefined)).toBeNull()
  })
})
