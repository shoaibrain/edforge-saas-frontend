import { describe, it, expect } from 'vitest'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { awayKindOf, backOf, dayCounts, dayPlaceOf, todayRows } from '../staff-day'
import type { PersonRow } from '../roster'
import type { RegisterLine } from '../attendance'

const row = (id: string, today: PersonRow['today'] = { kind: 'working' }) => ({ id, name: id, today }) as unknown as PersonRow
const leave = (over: Partial<LeaveRequestResponseDto>) => ({ leaveType: 'sick', startDate: '2027-02-10', endDate: '2027-02-10', durationType: 'full_day', status: 'approved', ...over }) as LeaveRequestResponseDto
// Mon–Fri, and Presidents' Day (Feb 15) closed.
const isOpen = (d: string) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && d !== '2027-02-15'

describe('one place per person today', () => {
  it('in, away or not marked, from the day word', () => {
    const r = row('a')
    expect(dayPlaceOf(r, { kind: 'in' })).toBe('in')
    expect(dayPlaceOf(r, { kind: 'late' })).toBe('in')
    expect(dayPlaceOf(r, { kind: 'half' })).toBe('in')
    expect(dayPlaceOf(r, { kind: 'half' }, { leave: leave({}) } as RegisterLine)).toBe('away')
    expect(dayPlaceOf(r, { kind: 'absent' })).toBe('away')
    expect(dayPlaceOf(r, { kind: 'leave' })).toBe('away')
    expect(dayPlaceOf(r, { kind: 'unmarked' })).toBe('unmarked')
    expect(dayPlaceOf(r, { kind: 'plain' })).toBe('in')
    expect(dayPlaceOf(row('b', { kind: 'suspended' }), { kind: 'plain' })).toBe('away')
  })

  it('the counts add up to All', () => {
    const rows = ['a', 'b', 'c', 'd'].map((id) => row(id))
    const place = { a: 'in', b: 'away', c: 'unmarked', d: 'in' } as const
    const c = dayCounts(rows, (r) => place[r.id as keyof typeof place])
    expect(c).toEqual({ all: 4, in: 2, away: 1, unmarked: 1 })
    expect(c.all).toBe(c.in + c.away + c.unmarked)
  })

  it('the card lists whoever is not in yet before the people away', () => {
    const rows = ['a', 'b', 'c'].map((id) => row(id))
    const place = { a: 'away', b: 'in', c: 'unmarked' } as const
    expect(todayRows(rows, (r) => place[r.id as keyof typeof place], () => ({ away: { kind: 'away' } })).map((r) => r.row.id)).toEqual(['c', 'a'])
  })
})

describe('the kind of absence and when they are back', () => {
  it('names the kind, never the reason', () => {
    expect(awayKindOf(leave({ reason: 'Flu' }), { kind: 'leave' })).toEqual({ kind: 'leave', type: 'sick' })
    expect(awayKindOf(leave({ durationType: 'half_day_am' }), { kind: 'leave' })).toEqual({ kind: 'morning' })
    expect(awayKindOf(undefined, { kind: 'absent' })).toEqual({ kind: 'absent' })
  })

  it('back on the next day the school is open, skipping weekends and closures', () => {
    expect(backOf(leave({}), '2027-02-10', isOpen)).toEqual({ kind: 'tomorrow', day: '2027-02-11' })
    expect(backOf(leave({ endDate: '2027-02-12' }), '2027-02-10', isOpen)).toEqual({ kind: 'on', day: '2027-02-16' })
    expect(backOf(leave({ durationType: 'half_day_am' }), '2027-02-10', isOpen)).toEqual({ kind: 'today' })
    expect(backOf(undefined, '2027-02-10', isOpen)).toBeUndefined()
  })
})
