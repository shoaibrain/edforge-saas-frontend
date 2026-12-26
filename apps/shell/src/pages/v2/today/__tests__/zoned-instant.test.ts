import { describe, expect, it } from 'vitest'
import { zonedInstant } from '../zoned-instant'

describe('zonedInstant', () => {
  it.each([
    ['2027-02-23', '15:30', 'America/Denver', '2027-02-23T22:30:00.000Z'],
    ['2027-07-01', '15:30', 'America/Denver', '2027-07-01T21:30:00.000Z'],
    ['2027-02-23', '09:00', 'Asia/Kathmandu', '2027-02-23T03:15:00.000Z'],
  ])('reads %s %s in %s', (day, time, zone, at) => {
    expect(zonedInstant(day, time, zone)).toBe(at)
  })

  it('is null until both are filled', () => {
    expect(zonedInstant('', '09:00')).toBeNull()
    expect(zonedInstant('2027-02-23', '')).toBeNull()
  })
})
