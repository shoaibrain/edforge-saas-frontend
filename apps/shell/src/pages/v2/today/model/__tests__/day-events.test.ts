import { describe, expect, it } from 'vitest'
import { daySpine } from '../day-spine'
import { eventItems } from '../day-events'

const P = (id: string, name: string, s: string, e: string, periodType = 'instructional') => ({ periodId: id, classPeriodName: name, startTime: s, endTime: e, periodType })
const SPINE = daySpine([
  P('p1', 'Period 1', '09:30', '10:15'), P('p2', 'Period 2', '10:15', '11:00'), P('p3', 'Period 3', '11:00', '11:45'),
  P('l', 'Lunch', '11:45', '12:15', 'lunch'), P('p7', 'Period 7', '14:30', '15:15'), P('p8', 'Period 8', '15:15', '16:00'),
], '10:48')
const NAMES = new Map([['mj', 'Monica Jenkins'], ['pr', 'Paul Rivera']])
const ev = (key: string, o: object) => ({ eventKey: key, eventType: 'other', description: key, audience: 'all', ...o })

describe('eventItems', () => {
  it('hangs what is still to come before dismissal, in the approved words', () => {
    const { items, breakLines } = eventItems({
      spine: SPINE, now: '10:48', names: NAMES,
      events: [
        ev('Morning briefing', { startTime: '09:00', endTime: '09:30', audience: 'faculty', location: 'Staff room', expectedHeadcount: 48 }),
        ev('Library visit, Grade 3', { startTime: '11:00', endTime: '11:45', location: 'Library', responsibleStaffIds: ['mj'], expectedHeadcount: 31 }),
        ev('Lunch duty', { startTime: '11:45', endTime: '12:15', audience: 'faculty', location: 'Dining hall', responsibleStaffIds: ['pr'] }),
        ev('Grade 4 back from the science museum', { startTime: '14:45', endTime: '15:00', location: 'Gate 2', expectedHeadcount: 32 }),
        ev('Staff meeting', { startTime: '15:30', endTime: '16:10', audience: 'faculty', location: 'Staff room', expectedHeadcount: 48 }),
        ev('Soccer practice, under 14', { startTime: '16:00', endTime: '17:00', location: 'Gym', responsibleStaffIds: ['pr'] }),
      ],
    })
    expect(items.map((i) => [i.at, i.title, i.sub])).toEqual([
      ['11:00', 'Library visit, Grade 3', 'Library · Monica Jenkins · 31 children'],
      ['14:45', 'Grade 4 back from the science museum', 'Gate 2 · 32 children'],
      ['15:30', 'Staff meeting', 'Staff room · 48 staff'],
    ])
    expect(breakLines).toEqual({ Lunch: '30 minutes. Paul Rivera is on lunch duty.' })
  })
})
