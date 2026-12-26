import { describe, expect, it } from 'vitest'
import { daySpine } from '../day-spine'
import { hangDay } from '../hang'
import { leaderRows, runName, type LeaderItem } from '../leader-view'

const p = (id: string, start: string, end: string, type = 'instructional') => ({ periodId: id, classPeriodName: id, startTime: start, endTime: end, periodType: type })
const bell = [
  p('Period 1', '09:30', '10:15'), p('Period 2', '10:15', '11:00'), p('Period 3', '11:00', '11:45'), p('Lunch', '11:45', '12:15', 'lunch'),
  p('Period 4', '12:15', '13:00'), p('Period 5', '13:00', '13:45'), p('Period 6', '13:45', '14:30'), p('Period 7', '14:30', '15:15'), p('Period 8', '15:15', '16:00'),
]
const items: LeaderItem[] = [
  { key: 'nm', periodId: 'Period 1', tone: 'warning', title: 'Grade 9 B and Grade 7 A didn’t take attendance', action: { label: 'See the 2 classes', look: 'tonal', to: '/classes?not-marked' } },
  { key: 'lib', at: '11:00', title: 'Library visit, Grade 3' },
  { key: 'trip', at: '14:45', title: 'Grade 4 back from the science museum' },
  { key: 'meet', at: '15:30', title: 'Staff meeting' },
  { key: 'leave', atDismissal: true, title: 'Decide 3 staff leave requests before staff go home' },
]

// The approved admin Today at 10:48 AM (design 2.0.1 + Shell 23).
describe('leaderRows', () => {
  const rows = leaderRows(hangDay(daySpine(bell, '10:48'), items), '10:48', { Lunch: '30 minutes. Paul Rivera is on lunch duty.' }, { 'Period 4+Period 5+Period 6': 'Nothing out of the ordinary: every class has its teacher.' })

  it('names each row as the school says it', () => {
    expect(rows.map((r) => [r.time, r.name])).toEqual([
      ['9:30 AM', 'Period 1'], ['10:15 AM', 'Period 2'], ['11:00 AM', 'Period 3'], ['11:45 AM', 'Lunch'],
      ['12:15 PM', 'Periods 4 to 6'], ['2:30 PM', 'Period 7'], ['3:15 PM', 'Period 8'], ['4:00 PM', 'Dismissal'],
    ])
  })

  it('marks now with the clock and the bell', () => {
    expect(rows[1]).toMatchObject({ st: 'now', p: 73, now: { time: '10:48 AM', bell: 'Bell in 12 min' } })
  })

  it('gives quiet rows one gray line', () => {
    expect(rows[3].quiet).toBe('30 minutes. Paul Rivera is on lunch duty.')
    expect(rows[4].quiet).toBe('Nothing out of the ordinary: every class has its teacher.')
  })

  it('shows an item’s own time only when it differs from its row', () => {
    expect(rows[2].items[0].at).toBeUndefined()
    expect(rows[5].items[0].at).toBe('2:45 PM')
    expect(rows[6].items[0].at).toBe('3:30 PM')
  })

  it('joins runs of periods in words', () => {
    expect(runName('Period 4', 'Period 6')).toBe('Periods 4 to 6')
  })
})
