import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { alreadyAsked, askBody, askedDays, dayPresets, daysProblem, recordPresets } from '../ask-leave'

const MON_FRI = [1, 2, 3, 4, 5]
const SUN_FRI = [0, 1, 2, 3, 4, 5]
const WED = '2027-02-10'

describe('the days on offer', () => {
  it('tomorrow, the end of next week and next week', () => {
    expect(dayPresets(WED, MON_FRI)).toEqual({
      tomorrow: { from: '2027-02-11', to: '2027-02-11' },
      end: { from: '2027-02-18', to: '2027-02-19' },
      week: { from: '2027-02-15', to: '2027-02-19' },
    })
  })
  it('follow the school’s own week, Sunday to Friday', () => {
    expect(dayPresets(WED, SUN_FRI)).toMatchObject({ end: { from: '2027-02-18', to: '2027-02-19' }, week: { from: '2027-02-14', to: '2027-02-19' } })
  })
  it('leave out a tomorrow the school never opens, and an end that is the whole week', () => {
    expect(dayPresets('2027-02-12', MON_FRI)).not.toHaveProperty('tomorrow')
    expect(dayPresets(WED, [1, 2])).not.toHaveProperty('end')
    expect(dayPresets(WED, [])).toEqual({})
  })
})

describe('days that can’t be asked for', () => {
  it.each([
    [undefined, 'missing'],
    [{ from: WED, to: '' }, 'missing'],
    [{ from: '2027-02-09', to: WED }, 'past'],
    [{ from: '2027-03-05', to: '2027-03-04' }, 'order'],
    [{ from: WED, to: '9999-01-01' }, 'far'],
    [{ from: WED, to: WED }, undefined],
  ])('%j: %s', (days, problem) => expect(daysProblem(days, WED)).toBe(problem))
})

describe('what is counted and sent', () => {
  it('names a closed day, never counts it, and does not count or name the weekend', () => {
    const closures = new Map([['2027-02-19', 'Staff learning day'], ['2027-02-20', 'Fair']])
    expect(askedDays({ from: '2027-02-18', to: '2027-02-22' }, MON_FRI, closures)).toEqual({ open: ['2027-02-18', '2027-02-22'], closed: [{ day: '2027-02-19', name: 'Staff learning day' }] })
  })
  it('runs from the first school day away to the last, with a reason only when there is one', () => {
    expect(askBody({ type: 'sick', length: 'full_day', open: ['2027-02-16', '2027-02-18'], reason: '  ' })).toEqual({ leaveType: 'sick', startDate: '2027-02-16', endDate: '2027-02-18', durationType: 'full_day' })
    expect(askBody({ type: 'sick', length: 'half_day_am', open: [WED], reason: ' Checkup ' })).toMatchObject({ endDate: WED, durationType: 'half_day_am', reason: 'Checkup' })
  })
  it('knows its own request again only while it waits, for the same days, type and length', () => {
    const body = askBody({ type: 'sick', length: 'full_day', open: [WED], reason: '' })
    const row = { leaveId: 'a', status: 'pending', ...body } as LeaveRequestResponseDto
    expect(alreadyAsked([row], body)).toBe(row)
    for (const other of [{ status: 'cancelled' }, { leaveType: 'annual' }, { endDate: '2027-02-11' }, { durationType: 'half_day_am' }]) expect(alreadyAsked([{ ...row, ...other } as LeaveRequestResponseDto], body)).toBeUndefined()
  })
})

describe('the days Record leave offers', () => {
  it('today, tomorrow and the rest of the week', () => {
    expect(recordPresets(WED, MON_FRI)).toEqual({ today: { from: WED, to: WED }, tomorrow: { from: '2027-02-11', to: '2027-02-11' }, week: { from: WED, to: '2027-02-12' } })
  })
  it('leave out a day the school never opens, and a week with one day left', () => {
    expect(recordPresets('2027-02-12', MON_FRI)).toEqual({ today: { from: '2027-02-12', to: '2027-02-12' } })
    expect(recordPresets('2027-02-13', MON_FRI)).toEqual({})
  })
  it('take a day already gone, up to a year back', () => {
    expect(daysProblem({ from: '2027-02-08', to: '2027-02-08' }, WED, true)).toBeUndefined()
    expect(daysProblem({ from: '2025-02-08', to: '2027-02-08' }, WED, true)).toBe('far')
  })
})
