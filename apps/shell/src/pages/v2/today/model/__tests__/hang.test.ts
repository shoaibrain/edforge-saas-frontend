import { describe, expect, it } from 'vitest'
import { daySpine } from '../day-spine'
import { hangDay } from '../hang'

const p = (id: string, start: string, end: string, type = 'instructional') => ({ periodId: id, classPeriodName: id, startTime: start, endTime: end, periodType: type })
// Alder Ridge School's bell (sample-school/school.json): eight periods, lunch, home at 4:00 PM.
const bell = [
  p('Period 1', '09:30', '10:15'),
  p('Period 2', '10:15', '11:00'),
  p('Period 3', '11:00', '11:45'),
  p('Lunch', '11:45', '12:15', 'lunch'),
  p('Period 4', '12:15', '13:00'),
  p('Period 5', '13:00', '13:45'),
  p('Period 6', '13:45', '14:30'),
  p('Period 7', '14:30', '15:15'),
  p('Period 8', '15:15', '16:00'),
]

describe('hangDay', () => {
  const spine = daySpine(bell, '10:48')
  const day = hangDay(spine, [
    { key: 'not-marked', periodId: 'Period 1', tone: 'warning' as const },
    { key: 'no-teacher', periodId: 'Period 2', tone: 'warning' as const },
    { key: 'library', at: '11:00' },
    { key: 'bus-back', at: '14:45' },
    { key: 'staff-meeting', at: '15:30' },
    { key: 'leave', atDismissal: true },
    { key: 'late-invoices' },
  ])

  it('hangs each item on the hour it is due', () => {
    const on = Object.fromEntries(day.rows.map((r) => [r.through ? `${r.name}..${r.through}` : r.name || 'home', r.items.map((i) => i.key)]))
    expect(on).toEqual({
      'Period 1': ['not-marked'],
      'Period 2': ['no-teacher'],
      'Period 3': ['library'],
      Lunch: [],
      'Period 4..Period 6': [],
      'Period 7': ['bus-back'],
      'Period 8': ['staff-meeting'],
      home: ['leave'],
    })
  })

  it('puts what has no hour in Not on the clock', () => {
    expect(day.offClock.map((i) => i.key)).toEqual(['late-invoices'])
  })

  it('keeps the now row filled to the minute', () => {
    const now = day.rows.find((r) => r.st === 'now')
    expect(now).toMatchObject({ name: 'Period 2', p: 73, bellIn: 12 })
  })
})
