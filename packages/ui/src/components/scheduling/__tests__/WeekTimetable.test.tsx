import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { WeekTimetable, weekFromMeetings } from '../WeekTimetable'

const PERIODS = [
  { periodId: 'p2', classPeriodName: 'Second', startTime: '10:45', endTime: '11:30', sortOrder: 2 },
  { periodId: 'p1', classPeriodName: 'First', startTime: '10:00', endTime: '10:45', sortOrder: 1 },
  { periodId: 'p9', classPeriodName: 'Unused', startTime: '15:00', endTime: '15:45', sortOrder: 9 },
]
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

describe('weekFromMeetings (#1051)', () => {
  it('rows are only the periods used, by time; a support class is marked; days outside the week and gone periods are left out', () => {
    const week = weekFromMeetings(
      [
        { title: 'Maths 10A', meetings: [{ dayOfWeek: 0, classPeriodId: 'p2' }, { dayOfWeek: 6, classPeriodId: 'p1' }] },
        { title: 'Science 9A', support: true, meetings: [{ dayOfWeek: 1, classPeriodId: 'p1' }, { dayOfWeek: 1, classPeriodId: 'gone' }] },
      ],
      PERIODS,
      [0, 1, 2, 3, 4, 5],
      (d) => DAY[d],
    )
    expect(week.periods.map((p) => p.label)).toEqual(['First', 'Second'])
    expect(week.periods[0].time).toBe('10:00–10:45')
    expect(week.days.map((d) => d.label)).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
    expect(week.cells).toEqual([
      { dayId: '0', periodId: 'p2', title: 'Maths 10A', subtitle: undefined, support: undefined },
      { dayId: '1', periodId: 'p1', title: 'Science 9A', subtitle: undefined, support: true },
    ])
  })

  it('names the shift (period set) on each row only when the week crosses more than one', () => {
    const sets = [
      { periodId: 'a', classPeriodName: 'One', startTime: '07:00', endTime: '07:40', periodSet: 'Morning' },
      { periodId: 'b', classPeriodName: 'Two', startTime: '10:00', endTime: '10:40', periodSet: 'Day' },
    ]
    const both = weekFromMeetings([{ title: 'X', meetings: [{ dayOfWeek: 0, classPeriodId: 'a' }, { dayOfWeek: 0, classPeriodId: 'b' }] }], sets, [0], (d) => DAY[d])
    expect(both.periods.map((p) => p.note)).toEqual(['Morning', 'Day'])
    const one = weekFromMeetings([{ title: 'X', meetings: [{ dayOfWeek: 0, classPeriodId: 'a' }] }], sets, [0], (d) => DAY[d])
    expect(one.periods[0]!.note).toBeUndefined()
  })

  it('draws a table a screen reader can walk, with the support role in words', () => {
    const week = weekFromMeetings([{ title: 'Science 9A', support: true, meetings: [{ dayOfWeek: 1, classPeriodId: 'p1' }] }], PERIODS, [0, 1], (d) => DAY[d])
    render(<WeekTimetable label="Timetable" {...week} supportLabel="Support" />)
    const table = screen.getByRole('table', { name: 'Timetable' })
    expect(within(table).getByRole('rowheader', { name: /First/ })).toBeInTheDocument()
    expect(within(table).getByText('Support')).toBeInTheDocument()
  })
})
