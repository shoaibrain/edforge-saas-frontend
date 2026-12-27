import { describe, expect, it } from 'vitest'
import { createKindRegistry, dayLookOf, monthDays, type CalendarItem, type SchoolDates } from '..'

const dates: SchoolDates = {
  start: '2026-08-24',
  end: '2027-06-10',
  weekStart: 0,
  weekend: [0, 6],
  closures: [
    { title: 'Presidents’ Day', start: '2027-02-15' },
    { title: 'Staff learning day', start: '2027-02-19', common: true },
  ],
  exams: [{ title: 'Winter term exams', start: '2027-02-12', end: '2027-02-22' }],
}
const kinds = createKindRegistry()
const days = Array.from({ length: 35 }, (_, i) => {
  const date = new Date(Date.UTC(2027, 0, 31 + i)).toISOString().slice(0, 10)
  return { date, number: String(Number(date.slice(8))), outside: !date.startsWith('2027-02') }
})
const item = (id: string, kind: string, start: string, more: Partial<CalendarItem> = {}): CalendarItem => ({ id, kind, title: id, start, ...more })
const month = (items: CalendarItem[], lead?: string, exams = dates.exams) => {
  const cells = monthDays(days, items, { dates: { ...dates, exams }, kinds, today: '2027-02-10', lead })
  return (date: string) => cells.find((cell) => cell.date === date)!
}

describe('monthDays', () => {
  it('lays the exam run under its school days, broken by the weekend and by closed days', () => {
    const at = month([])
    const ends = (date: string) => at(date).bars.map((bar) => [bar!.type, bar!.first, bar!.last])
    expect(ends('2027-02-12')).toEqual([['exam', true, true]])
    expect(at('2027-02-13')).toMatchObject({ weekend: true, exam: false, bars: [] })
    expect(at('2027-02-15')).toMatchObject({ exam: false, closed: { title: 'Presidents’ Day', common: false } })
    expect(ends('2027-02-16')).toEqual([['exam', true, false]])
    expect(ends('2027-02-17')).toEqual([['exam', false, false]])
    expect(ends('2027-02-18')).toEqual([['exam', false, true]])
    expect(at('2027-02-19').closed).toEqual({ title: 'Staff learning day', common: true })
    expect(ends('2027-02-22')).toEqual([['exam', true, true]])
  })

  it('draws no exam rule for a viewer whose exams are off, and keeps the closed days', () => {
    const at = month([], undefined, [])
    expect(at('2027-02-16')).toMatchObject({ exam: false, bars: [] })
    expect(at('2027-02-16').exams).toBeUndefined()
    expect(at('2027-02-15').closed?.title).toBe('Presidents’ Day')
  })

  it('gives each leave its own lane, and its status only when there is room for the words', () => {
    const at = month([
      item('Ryan Doyle', 'leave', '2027-02-10', { end: '2027-02-12', status: { word: 'Covered' } }),
      item('Allison Porter', 'leave', '2027-02-10', { status: { word: 'Covered' } }),
    ])
    expect(at('2027-02-10').bars.map((bar) => [bar!.title, bar!.status, bar!.first, bar!.last])).toEqual([
      ['Ryan Doyle', 'Covered', true, false],
      ['Allison Porter', undefined, true, true],
    ])
    expect(at('2027-02-11').bars.map((bar) => bar?.title)).toEqual(['Ryan Doyle'])
    expect(at('2027-02-12').bars.map((bar) => bar?.type)).toEqual(['leave', 'exam'])
  })

  it('writes an hour away as a line, not as a bar over the day', () => {
    const day = month([item('Dentist', 'leave', '2027-02-09', { startMinute: 600, endMinute: 660 })])('2027-02-09')
    expect(day.bars).toEqual([])
    expect(day.lines.map((line) => line.id)).toEqual(['Dentist'])
  })

  it('keeps three rows, counting the bars, and gives the last one to the count', () => {
    const lines = (date: string, n: number) => Array.from({ length: n }, (_, i) => item(`${date}-${i}`, 'meeting', date, { startMinute: 480 + i }))
    const at = month([...lines('2027-02-02', 3), ...lines('2027-02-03', 4), ...lines('2027-02-16', 3), ...lines('2027-02-15', 1), ...lines('2027-02-19', 2)])
    expect(at('2027-02-02').more).toBe(0)
    expect(at('2027-02-03').more).toBe(2)
    expect(at('2027-02-16').more).toBe(2)
    expect(at('2027-02-15').more).toBe(0)
    expect(at('2027-02-19').more).toBe(2)
  })

  it('puts the viewer’s own layer first', () => {
    const items = [item('assembly', 'meeting', '2027-02-10', { startMinute: 480 }), item('bills', 'fees', '2027-02-10', { startMinute: 900 })]
    expect(month(items)('2027-02-10').lines.map((line) => [line.id, line.lead])).toEqual([['assembly', false], ['bills', false]])
    expect(month(items, 'fees')('2027-02-10').lines.map((line) => [line.id, line.lead])).toEqual([['bills', true], ['assembly', false]])
  })
})

describe('dayLookOf', () => {
  const look = (n: number) =>
    dayLookOf({ date: '2027-02-16', items: Array.from({ length: n }, (_, i) => item(`Item ${i}`, 'meeting', '2027-02-16', i === 0 ? { status: { word: 'Not covered', tone: 'warning' } } : {})) }, { kinds, title: 'Tuesday, February 16', period: 'Winter term' })

  it('names five items by what they are, and counts the rest', () => {
    expect(look(7)).toMatchObject({ id: '2027-02-16', kind: 'day', title: 'Tuesday, February 16', when: '7 items', time: 'Winter term', say: 'And 2 more.' })
    expect(look(7).facts).toHaveLength(5)
    expect(look(7).facts![0]).toMatchObject({ kind: 'meeting', label: kinds.get('meeting')!.word, tone: 'warning' })
  })

  it('says nothing more when they all fit', () => {
    expect(look(5).say).toBeUndefined()
    expect(look(1).when).toBe('1 item')
  })
})
