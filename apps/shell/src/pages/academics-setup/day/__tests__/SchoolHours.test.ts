/**
 * School hours (SET-B5 follow-up): the values a save sends and the refusal the
 * server would give, so the pilot's 06:00–17:00 day is set by the school
 * admin, not by editing the database.
 */
import { describe, expect, it } from 'vitest'
import { hoursChanges, hoursProblem, type SchoolHoursValues } from '../SchoolHours'

const HOURS: SchoolHoursValues = { startTime: '06:00', endTime: '17:00', periodDuration: 45 }

describe('school hours', () => {
  it('accepts a day that starts at 6 and ends at 5 in the afternoon', () => {
    expect(hoursProblem(HOURS)).toBeNull()
    expect(hoursProblem({ ...HOURS, startTime: '06:00', endTime: '11:00' })).toBeNull()
  })

  it('refuses an end at or before the start, and a missing side', () => {
    expect(hoursProblem({ ...HOURS, endTime: '06:00' })).toBe('order')
    expect(hoursProblem({ ...HOURS, endTime: '05:00' })).toBe('order')
    expect(hoursProblem({ ...HOURS, startTime: '' })).toBe('empty')
    expect(hoursProblem({ ...HOURS, endTime: '' })).toBe('empty')
  })

  it('sends only the fields that changed', () => {
    expect(hoursChanges(HOURS, { ...HOURS, endTime: '16:00' })).toEqual({ endTime: '16:00' })
    expect(hoursChanges(HOURS, { ...HOURS, startTime: '05:30', periodDuration: 40 })).toEqual({ startTime: '05:30', periodDuration: 40 })
    expect(hoursChanges(HOURS, HOURS)).toEqual({})
  })
})
