import { describe, expect, it } from 'vitest'
import { createKindRegistry, dayRows, periodAt, scheduleGroups, type CalendarItem } from '..'

const kinds = createKindRegistry()
const item = (id: string, kind: string, start: string, more: Partial<CalendarItem> = {}): CalendarItem => ({ id, kind, title: id, start, ...more })
const day = (date: string, more = {}) => ({ date, name: date, day: date, label: date, ...more })
const ids = (rows: { id: string }[]) => rows.map((row) => row.id)

describe('dayRows', () => {
  it('reads all-day items by layer, then the clock, and repeats a run on each day it covers', () => {
    const items = [
      item('late', 'club', '2027-02-10', { startMinute: 960 }),
      item('away', 'leave', '2027-02-09', { end: '2027-02-11' }),
      item('early', 'meeting', '2027-02-10', { startMinute: 540 }),
      item('fee', 'fees', '2027-02-10'),
    ]
    expect(ids(dayRows(items, '2027-02-10', kinds))).toEqual(['fee', 'away', 'early', 'late'])
    expect(ids(dayRows(items, '2027-02-11', kinds))).toEqual(['away'])
    expect(dayRows(items, '2027-02-12', kinds)).toEqual([])
  })

  it('folds like items into one row that opens the item the feed names', () => {
    const fold = { key: 'exams', title: 'Winter term exams begin', where: 'Classrooms', who: '31 exams', opens: 'e2' }
    const items = ['e1', 'e2', 'e3'].map((id) => item(id, 'exam', '2027-02-12', { startMinute: 600, where: 'Hall', status: { word: 'Late' }, fold }))
    const rows = dayRows(items, '2027-02-12', kinds)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 'e2', title: 'Winter term exams begin', where: 'Classrooms', who: '31 exams', startMinute: 600 })
    expect(rows[0]!.status).toBeUndefined()
  })
})

describe('scheduleGroups', () => {
  const days = [day('2027-02-10'), day('2027-02-11'), day('2027-02-12'), day('2027-02-13', { closed: 'Saturday' }), day('2027-02-14', { skip: true })]
  const items = [item('a', 'club', '2027-02-12', { startMinute: 600 })]
  const dates = (finding?: boolean) => scheduleGroups({ days, items, kinds, today: '2027-02-10', finding }).map((group) => group.day.date)

  it('keeps today when nothing is on, drops other empty days, and names a closed one', () => {
    expect(dates()).toEqual(['2027-02-10', '2027-02-12', '2027-02-13'])
  })
  it('leaves closed days out while something is being looked for', () => {
    expect(dates(true)).toEqual(['2027-02-10', '2027-02-12'])
  })
})

it('names the period a time falls in, and says nothing between two of them', () => {
  const bell = [
    { id: '1', name: 'Period 1', start: 570, end: 615 },
    { id: 'l', name: 'Lunch', start: 620, end: 650, isBreak: true },
  ]
  expect([500, 570, 617, 620, 650].map((minute) => periodAt(minute, bell))).toEqual(['before', { name: 'Period 1' }, undefined, { name: 'Lunch' }, 'after'])
  expect(periodAt(600, [])).toBeUndefined()
})
