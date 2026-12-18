import { describe, expect, it } from 'vitest'
import { afternoonOf, boardSpan, breaksOf, checkPlan, columnsOf, nowLineAt, pickDay, slotStarts, stageOf, toHHMM, toMinutes, totalsOf, type Day, type Slot } from '../meetings-model'

const slot = (teacher: string, start: string, end: string, extra: Partial<Slot> = {}): Slot => ({
  slotId: `${teacher}~${start.replace(':', '')}`,
  ptmId: 'p1',
  teacherUserId: teacher,
  startTime: start,
  endTime: end,
  booked: false,
  version: 1,
  ...extra,
})
const day = (id: string, date: string, status: Day['status']): Day => ({
  ptmId: id,
  schoolId: 's',
  title: id,
  date,
  status,
  createdBy: 'u',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  version: 1,
})

describe('meeting times', () => {
  it('reads and writes the clock', () => {
    expect(toMinutes('13:05')).toBe(785)
    expect(toHHMM(785)).toBe('13:05')
    expect(toMinutes('nope')).toBeNaN()
  })

  it('opens every whole meeting that ends by the end time, as the server does', () => {
    expect(slotStarts('13:00', '14:00', 15)).toEqual([780, 795, 810, 825])
    expect(slotStarts('13:00', '13:50', 15)).toEqual([780, 795, 810])
    expect(slotStarts('14:00', '13:00', 10)).toEqual([])
    expect(slotStarts('13:00', '14:00', 4)).toEqual([])
  })

  it('checks a plan before it is sent', () => {
    expect(checkPlan('14:00', '13:00', 10, []).problem).toBe('order')
    expect(checkPlan('13:00', '13:04', 5, []).problem).toBe('short')
    const tooMany = checkPlan('08:00', '17:00', 5, [])
    expect(tooMany.problem).toBe('too-many')
    expect(tooMany.starts).toHaveLength(108)
    expect(checkPlan('13:00', '15:00', 10, [slot('t', '14:30', '14:40')]).problem).toBe('overlap')
    expect(checkPlan('13:00', '14:30', 10, [slot('t', '14:30', '14:40')])).toEqual({ starts: [780, 790, 800, 810, 820, 830, 840, 850, 860], problem: null })
  })
})

describe('the board', () => {
  const slots = [
    slot('b', '13:30', '13:40', { booked: true, outcome: 'attended', location: 'Room 105' }),
    slot('a', '13:10', '13:20', { location: 'Room 204' }),
    slot('a', '13:00', '13:10', { booked: true, location: 'Room 204' }),
    slot('a', '13:40', '13:50', { booked: true, outcome: 'no_show', location: 'Room 204' }),
  ]

  it('makes one column per teacher in the order their afternoon starts', () => {
    const cols = columnsOf(slots)
    expect(cols.map((c) => c.teacherUserId)).toEqual(['a', 'b'])
    expect(cols[0].slots.map((s) => s.startTime)).toEqual(['13:00', '13:10', '13:40'])
    expect(cols[0]).toMatchObject({ location: 'Room 204', booked: 2, attended: 0, noShow: 1 })
    expect(totalsOf(cols)).toEqual({ times: 4, booked: 3, attended: 1, noShow: 1, rooms: 2 })
  })

  it('draws against whole half hours and finds the breaks', () => {
    expect(boardSpan(slots)).toEqual({ from: 780, to: 840 })
    expect(boardSpan([], [900, 960])).toEqual({ from: 900, to: 960 })
    expect(breaksOf(columnsOf(slots)[0].slots)).toEqual([{ from: 800, to: 820 }])
  })

  it('names the stage', () => {
    expect([stageOf(day('x', '2026-12-18', 'draft')), stageOf(day('x', '2026-12-18', 'open')), stageOf(day('x', '2026-12-18', 'closed'))]).toEqual([0, 1, 2])
  })

  it("opens on today's or the next day, else the latest past one", () => {
    const days = [day('old', '2026-11-01', 'closed'), day('later', '2026-12-30', 'open'), day('draft', '2026-12-18', 'draft'), day('open', '2026-12-18', 'open')]
    expect(pickDay(days, '2026-12-18')?.ptmId).toBe('open')
    expect(pickDay([day('old', '2026-11-01', 'closed'), day('older', '2026-10-01', 'closed')], '2026-12-18')?.ptmId).toBe('old')
    expect(pickDay([], '2026-12-18')).toBeNull()
  })
})

describe('the afternoon', () => {
  const rows = [
    slot('a', '13:00', '13:10', { booked: true, outcome: 'attended' }),
    slot('a', '13:10', '13:20', { booked: true }),
    slot('a', '13:20', '13:30'),
    slot('a', '13:30', '13:40', { booked: true }),
  ]

  it('lists the booked times in order and opens the one on now', () => {
    const { rows: list, current } = afternoonOf(rows, 13 * 60 + 15)
    expect(list.map((s) => s.startTime)).toEqual(['13:00', '13:10', '13:30'])
    expect(current).toBe(1)
    expect(afternoonOf(rows, 13 * 60 + 35).current).toBe(2)
    expect(afternoonOf(rows, null).current).toBe(1)
  })

  it('puts the now line between the meeting on now and the next', () => {
    const list = afternoonOf(rows, null).rows
    expect(nowLineAt(list, 13 * 60 + 15)).toBe(2)
    expect(nowLineAt(list, 12 * 60)).toBeNull()
    expect(nowLineAt(list, null)).toBeNull()
  })
})
