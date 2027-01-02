import { describe, expect, it } from 'vitest'
import { gateClasses, gateDay, gateStacks, gateWindow, minutesOf } from '../gate-times'

const person = (id: string) => ({ id, name: id, sub: '' })

describe('gate times', () => {
  it('reads a wall clock and refuses what is not one', () => {
    expect(minutesOf('07:42')).toBe(462)
    expect(minutesOf(undefined)).toBeNull()
    expect(minutesOf('soon')).toBeNull()
  })

  it('orders taps by time and names who did not tap; late only after a start the school has', () => {
    const punches = [{ personId: 'b', firstIn: '09:20', lastOut: '10:20' }, { personId: 'a', firstIn: '08:00' }]
    const day = gateDay([person('a'), person('b'), person('c')], punches, (_, at) => at > 540)
    expect(day.inn.map((t) => [t.id, t.late, t.out])).toEqual([['a', false, null], ['b', true, 620]])
    expect(day.away.map((p) => p.id)).toEqual(['c'])
    expect(gateDay([person('b')], punches, () => false).inn[0]!.late).toBe(false)
  })

  it('widens the drawn morning to hold an early and a late tap, on the half hour', () => {
    expect(gateWindow([500], { from: 390, to: 600 })).toEqual({ from: 390, to: 600 })
    expect(gateWindow([350, 731], { from: 390, to: 600 })).toEqual({ from: 330, to: 750 })
  })

  it('stacks people who arrive in the same bin', () => {
    expect(gateStacks([{ in: 391 }, { in: 394 }, { in: 396 }], 390, 5).map((s) => [s.at, s.taps.length])).toEqual([[392.5, 2], [397.5, 1]])
  })

  it('counts each class, in grade then section order', () => {
    const students = [
      { id: '1', grade: '10', section: 'A' },
      { id: '2', grade: '9', section: 'B' },
      { id: '3', grade: '9', section: 'B' },
    ]
    const taps = gateDay([person('2')], [{ personId: '2', firstIn: '10:00' }], (_, at) => at > 570).inn
    expect(gateClasses(students, taps).map((c) => [c.key, c.inn, c.total, c.late])).toEqual([['9-B', 1, 2, 1], ['10-A', 0, 1, 0]])
  })
})
