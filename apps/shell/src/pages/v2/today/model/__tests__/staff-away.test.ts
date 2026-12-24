import { describe, expect, it } from 'vitest'
import { staffAwayView, type AwayLeave, type StaffName } from '../staff-away'

const TODAY = '2027-02-10'
const leave = (staffId: string, staffName: string, over: Partial<AwayLeave>): AwayLeave => ({ staffId, staffName, leaveType: 'sick', startDate: TODAY, endDate: TODAY, ...over })
const AWAY = [
  leave('ap', 'Allison Porter', { reason: 'Sick' }),
  leave('rd', 'Ryan Doyle', { leaveType: 'professional_development', endDate: '2027-02-12', reason: 'Training in Ridgeton' }),
  leave('jg', 'Jasmine Garcia', { leaveType: 'personal', durationType: 'half_day_am', reason: 'Personal, morning' }),
]
const STAFF = new Map<string, StaffName>([
  ['ap', { staffId: 'ap', name: 'Allison Porter', title: 'Teacher · Spanish' }],
  ['rd', { staffId: 'rd', name: 'Ryan Doyle', title: 'Teacher · Science' }],
  ['jg', { staffId: 'jg', name: 'Jasmine Garcia', title: 'Teacher · Spanish' }],
])
const PAIGE: StaffName = { staffId: 'pl', name: 'Paige Lawson', title: 'Teacher · Art' }
// Feb 11, 12 and 16 are school days; the weekend and Presidents' Day (Feb 15) are not.
const DAYS = new Set(['2027-02-10', '2027-02-11', '2027-02-12', '2027-02-16', '2027-02-17'])

describe('staffAwayView', () => {
  it('says the drawn morning: three away, one not in, 44 of 48', () => {
    const v = staffAwayView({ today: TODAY, away: AWAY, notIn: [PAIGE], staff: STAFF, schoolDays: DAYS, inToday: { in: 44, of: 48 } })!
    expect(v.summary).toBe('3 are away, 1 isn’t in yet.')
    expect(v.rows.map((r) => [r.name, r.sub, r.subject, !!r.warning])).toEqual([
      ['Allison Porter', 'Off sick · back tomorrow', 'Spanish', false],
      ['Ryan Doyle', 'Training in Ridgeton · back Tuesday, Feb 16', 'Science', false],
      ['Jasmine Garcia', 'Personal, this morning', 'Spanish', false],
      ['Paige Lawson', 'Not signed in yet', 'Art', true],
    ])
    expect(v.foot).toEqual({ text: '44 of 48 in today', label: 'See all', to: 'staff', aria: 'See all staff, in People' })
  })

  it('says when a morning off ends only from the time the leave records (#2546)', () => {
    const at = (returnTime?: string) => staffAwayView({ today: TODAY, away: [{ ...AWAY[2], returnTime }], notIn: [], staff: STAFF })!.rows[0].sub
    expect(at('13:00')).toBe('Personal, this morning · in at 1:00 PM')
    expect(at(undefined)).toBe('Personal, this morning')
  })

  it('keeps a sick or personal reason private', () => {
    const v = staffAwayView({ today: TODAY, away: [leave('ap', 'Allison Porter', { reason: 'Flu, fever since Monday' })], notIn: [], staff: STAFF })!
    expect(v.rows[0].sub).toBe('Off sick')
    expect(v.summary).toBe('1 is away.')
  })

  it('leaves the back day off when the calendar is not read', () => {
    const v = staffAwayView({ today: TODAY, away: AWAY.slice(1, 2), notIn: [], staff: STAFF })!
    expect(v.rows[0].sub).toBe('Training in Ridgeton')
  })

  it('draws nothing when everyone is in', () => {
    expect(staffAwayView({ today: TODAY, away: [], notIn: [], staff: STAFF })).toBeNull()
  })

  it('counts two not in', () => {
    const v = staffAwayView({ today: TODAY, away: [], notIn: [PAIGE, { staffId: 'x', name: 'Sam Reed' }], staff: STAFF })!
    expect(v.summary).toBe('2 aren’t in yet.')
  })
})
