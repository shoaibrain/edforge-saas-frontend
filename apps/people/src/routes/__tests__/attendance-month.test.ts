import { describe, expect, it } from 'vitest'
import { monthLines, schoolDaysIn, type PersonRow } from '../../lib/people'

const row = (id: string, name: string, over: Partial<{ hireDate: string; onStaff: boolean; suspended: boolean }> = {}) =>
  ({ id, name, onStaff: over.onStaff ?? true, today: { kind: over.suspended ? 'suspended' : 'working' }, staff: { hireDate: over.hireDate } }) as unknown as PersonRow

const day = (date: string, entries: Array<[string, string]>) =>
  ({ schoolId: 's', date, markedBy: 'u', markedAt: '', version: 1, entries: entries.map(([staffId, status]) => ({ staffId, status })) }) as never

const leave = (staffId: string, date: string, durationType = 'full_day') => ({ staffId, startDate: date, endDate: date, durationType, status: 'approved' }) as never

// Mon 1 to Sun 7 Feb 2027; Monday to Friday school, the 3rd a holiday, today the 5th.
const dates = ['2027-02-01', '2027-02-02', '2027-02-03', '2027-02-04', '2027-02-05', '2027-02-06', '2027-02-07']
const base = { dates, today: '2027-02-05', openWeekdays: [1, 2, 3, 4, 5], closed: new Set(['2027-02-03']) }

describe('a month of staff attendance', () => {
  it('counts school days up to today, without weekends or holidays, but keeps a closed day somebody was marked on', () => {
    expect(schoolDaysIn({ ...base, days: [] })).toEqual(['2027-02-01', '2027-02-02', '2027-02-04', '2027-02-05'])
    expect(schoolDaysIn({ ...base, days: [day('2027-02-03', [['a', 'present']])] })).toContain('2027-02-03')
  })

  it('counts in without late, takes leave from the record or the approval, and never assumes anyone in', () => {
    const [a] = monthLines({
      ...base,
      rows: [row('a', 'Ann')],
      days: [day('2027-02-01', [['a', 'late']]), day('2027-02-02', [['a', 'half_day']])],
      leaves: [leave('a', '2027-02-04')],
    })
    expect(a!.marks.map((m) => m.mark)).toEqual(['late', 'in', 'closed', 'leave', 'unmarked', 'none', 'none'])
    expect([a!.in, a!.late, a!.absent, a!.leave]).toEqual([1, 1, 0, 1])
  })

  it('lets a saved mark beat approved leave, and draws nothing before someone joined or after today', () => {
    const [a] = monthLines({
      ...base,
      today: '2027-02-04',
      rows: [row('a', 'Ann', { hireDate: '2027-02-02' })],
      days: [day('2027-02-04', [['a', 'present']])],
      leaves: [leave('a', '2027-02-04'), leave('a', '2027-02-02', 'half_day_am')],
    })
    expect(a!.marks.map((m) => m.mark)).toEqual(['none', 'unmarked', 'closed', 'in', 'none', 'none', 'none'])
  })

  it('puts the most absent first, then the most late, and leaves out people not on the roll', () => {
    const lines = monthLines({
      ...base,
      rows: [row('a', 'Ann'), row('b', 'Bo'), row('c', 'Cy'), row('d', 'Di', { suspended: true }), row('e', 'Ed', { onStaff: false })],
      days: [day('2027-02-01', [['a', 'present'], ['b', 'late'], ['c', 'absent']])],
      leaves: [],
    })
    expect(lines.map((l) => l.row.name)).toEqual(['Cy', 'Bo', 'Ann'])
  })
})
