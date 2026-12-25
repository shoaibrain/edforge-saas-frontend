import { describe, expect, it } from 'vitest'
import type { V2Role } from '../../../../config/nav-v2'
import { createDates } from '../dates'
import { readPlace, writePlace } from '../usePlaceInTime'
import { examsBegin, nextClass, opensOn, step, termFor } from '../views'

const TODAY = '2027-02-10'
const terms = [
  { start: '2026-08-24', end: '2026-11-20' },
  { start: '2026-11-30', end: '2027-02-26' },
  { start: '2027-03-08', end: '2027-06-11' },
]
const context = { dates: createDates(), today: TODAY, weekend: [0, 6], terms }

describe('what the calendar opens on', () => {
  it.each<[V2Role, string, string]>([
    ['admin', 'day', 'schedule'],
    ['principal', 'day', 'schedule'],
    ['vice-principal', 'day', 'schedule'],
    ['teacher', 'day', 'day'],
    ['student', 'day', 'day'],
    ['counselor', 'day', 'schedule'],
    ['staff', 'day', 'schedule'],
    ['nurse', 'schedule', 'schedule'],
    ['parent', 'schedule', 'schedule'],
    ['accountant', 'month', 'schedule'],
  ])('%s: %s, on a phone %s', (role, wide, phone) => {
    expect([opensOn(role, false), opensOn(role, true)]).toEqual([wide, phone])
  })
})

describe('previous and next', () => {
  it('steps a day over the weekend', () => {
    expect(step('day', '2027-02-12', 1, context)).toBe('2027-02-15')
    expect(step('day', '2027-02-15', -1, context)).toBe('2027-02-12')
    expect(step('day', TODAY, 1, { ...context, weekend: [0, 1, 2, 3, 4, 5, 6] })).toBe('2027-02-11')
  })

  it('steps a week, a month and a term, and lands on today in the one that holds it', () => {
    expect([step('week', TODAY, 1, context), step('schedule', TODAY, -1, context)]).toEqual(['2027-02-17', '2027-02-03'])
    expect([step('month', TODAY, 1, context), step('month', '2027-03-15', -1, context)]).toEqual(['2027-03-01', TODAY])
    expect([step('term', TODAY, 1, context), step('term', '2027-03-08', -1, context)]).toEqual(['2027-03-08', TODAY])
  })

  it('stays put where there is nowhere to go', () => {
    expect(step('term', '2027-04-01', 1, context)).toBe('2027-04-01')
    expect(step('year', TODAY, 1, context)).toBe(TODAY)
  })

  it('names the next term between two', () => {
    expect(termFor(terms, '2027-03-02')).toBe(terms[2])
    expect(termFor(terms, '2027-07-01')).toBe(terms[2])
  })
})

describe('the first day of a term’s exams', () => {
  const run = { id: 'e', kind: 'exam', title: 'Winter term exams', start: '2027-02-12', end: '2027-02-19' }
  it('is one day in the week they begin, and the whole run after it', () => {
    expect(examsBegin([run], { from: '2027-02-08', to: '2027-02-14' })).toEqual([{ ...run, end: undefined, title: 'Winter term exams begin', short: 'Exams begin' }])
    expect(examsBegin([run], { from: '2027-02-15', to: '2027-02-21' })).toEqual([run])
  })
})

describe('the place in the address', () => {
  it('reads a view, a day and what is open; anything else falls back', () => {
    expect(readPlace('?view=week&day=2027-02-12&item=x', 'day', TODAY)).toEqual({ view: 'week', day: '2027-02-12', all: false, add: false, item: 'x' })
    expect(readPlace('?view=agenda&day=soon', 'day', TODAY)).toEqual({ view: 'day', day: TODAY, all: false, add: false })
  })

  it('reads an older link’s Bikram Sambat day', () => {
    expect(readPlace('?date=2083-10-28', 'day', TODAY).day).toBe('2027-02-11')
  })

  it('shows where a new event lands when its link names no view', () => {
    expect(readPlace('?add=1', 'month', TODAY, 'week')).toMatchObject({ view: 'week', add: true })
    expect(readPlace('?add=1&view=day', 'month', TODAY, 'week').view).toBe('day')
  })

  it('writes today as no day at all and keeps what isn’t its own', () => {
    expect(writePlace('?date=2083-10-28&ref=today', { view: 'week', day: TODAY, all: false, add: false }, TODAY)).toBe('?ref=today&view=week')
    expect(writePlace('', { view: 'day', day: '2027-02-11', all: true, add: true, item: 'x' }, TODAY)).toBe('?view=day&day=2027-02-11&all=1&item=x&add=1')
  })
})

describe('nextClass', () => {
  const lesson = (id: string, start: number, date = '2027-02-10') => ({ id, date, start, end: start + 45, subject: `Subject ${id}`, title: '8 B', where: 'Room 207' })

  it('names the next one today and counts those after it', () => {
    const lessons = [lesson('c', 780), lesson('a', 540), lesson('b', 660), lesson('d', 600, '2027-02-11')]
    expect(nextClass(lessons, '2027-02-10', 615)).toMatchObject({ title: 'Subject b is next', startMinute: 660, where: 'Room 207', who: '1 more class today' })
  })

  it('names the teacher beside the room where the classroom has one', () => {
    expect(nextClass([{ ...lesson('a', 660), teacher: 'Brenda Shepherd' }], '2027-02-10', 600)).toMatchObject({ where: 'Room 207 · Brenda Shepherd' })
  })

  it('says nothing once the last has begun', () => {
    expect(nextClass([lesson('a', 540)], '2027-02-10', 600)).toBeUndefined()
  })
})
