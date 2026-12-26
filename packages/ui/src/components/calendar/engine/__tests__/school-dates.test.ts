import { describe, expect, it } from 'vitest'
import { termWeeks, yearMonth, type SchoolDates, type TermOptions } from '..'

/** Alder Ridge School, 2026-27. */
const dates: SchoolDates = {
  start: '2026-08-01',
  end: '2027-07-31',
  weekStart: 0,
  weekend: [0, 6],
  closures: [
    { title: 'Summer break', start: '2026-08-01', end: '2026-08-21', common: true },
    { title: 'Labor Day', start: '2026-09-07' },
    { title: 'Indigenous Peoples’ Day', start: '2026-10-12' },
    { title: 'Thanksgiving break', start: '2026-11-25', end: '2026-11-27' },
    { title: 'Winter break', start: '2026-12-21', end: '2027-01-01', common: true },
    { title: 'Martin Luther King Jr. Day', start: '2027-01-18' },
    { title: 'Presidents’ Day', start: '2027-02-15' },
    { title: 'Staff learning day', start: '2027-02-19', common: true },
    { title: 'Conference day', start: '2027-02-24', common: true },
    { title: 'Spring break', start: '2027-03-15', end: '2027-03-19', common: true },
    { title: 'Memorial Day', start: '2027-05-31' },
    { title: 'Summer break', start: '2027-06-14', end: '2027-07-31', common: true },
  ],
  exams: [
    { title: 'Fall term exams', start: '2026-11-16', end: '2026-11-20' },
    {
      title: 'Winter term exams',
      start: '2027-02-12',
      end: '2027-02-22',
      subjects: [
        { date: '2027-02-12', name: 'English' },
        { date: '2027-02-16', name: 'Math' },
        { date: '2027-02-17', name: 'Spanish' },
        { date: '2027-02-18', name: 'Science' },
        { date: '2027-02-22', name: 'History' },
      ],
    },
    { title: 'Final exams', start: '2027-06-01', end: '2027-06-08' },
  ],
}
const monthOf = (year: number, month: number) =>
  Array.from({ length: new Date(Date.UTC(year, month, 0)).getUTCDate() }, (_, i) => ({ date: `${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`, number: String(i + 1) }))
const month = (year: number, m: number, more: Partial<SchoolDates> = {}) => yearMonth(monthOf(year, m), { ...dates, ...more }, '2027-02-10')
/** Notes keep a number beside its word with a no-break space. */
const plain = (text: string) => text.replace(/\u00a0/g, ' ')
const pick = (m: ReturnType<typeof month>, key: 'closed' | 'exam') => m.days.filter((day) => day[key]).map((day) => `${day[key]!.first ? '[' : ''}${day.number}${day[key]!.last ? ']' : ''}`).join(' ')

describe('yearMonth', () => {
  it('names each month’s marks as the design does', () => {
    const notes = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7].map((m) => plain(month(m > 7 ? 2026 : 2027, m).note))
    expect(notes).toEqual([
      'First day of school, 24',
      'Labor Day 7',
      'Indigenous Peoples’ Day 12',
      'Fall term exams 16 to 20 · Thanksgiving break 25 to 27',
      'Winter break from 21',
      'Back on 4 · Martin Luther King Jr. Day 18',
      'Winter term exams 12 to 22 · no school 15, 19 and 24',
      'Spring break 15 to 19',
      '',
      'Memorial Day 31',
      'Final exams 1 to 8 · last day 11',
      'Summer break',
    ])
  })

  it('draws a break as one band a week, with the weekend inside it and not the one at its edge', () => {
    expect(pick(month(2026, 12), 'closed')).toBe('[21 22 23 24 25 26] [27 28 29 30 31]')
    expect(pick(month(2027, 1), 'closed')).toBe('[1] [18]')
    expect(pick(month(2026, 11), 'closed')).toBe('[25 26 27]')
    expect(pick(month(2026, 8), 'closed')).toBe('[1] [2 3 4 5 6 7 8] [9 10 11 12 13 14 15] [16 17 18 19 20 21]')
  })

  it('reads the months outside the school year as the break, with no closure recorded', () => {
    const july = month(2027, 7, { end: '2027-06-11', closures: [] })
    expect(july.note).toBe('Summer break')
    expect(july.days.every((day) => day.closed)).toBe(true)
    expect(pick(month(2026, 8, { start: '2026-08-24', closures: [] }), 'closed')).toBe('[1] [2 3 4 5 6 7 8] [9 10 11 12 13 14 15] [16 17 18 19 20 21]')
  })

  it('rules the exams from a week’s first exam day to its last, under a day off', () => {
    expect(pick(month(2027, 2), 'exam')).toBe('[12] [16 17 18] [22]')
    const midweek = month(2027, 2, { closures: [{ title: 'Snow day', start: '2027-02-17' }] })
    expect(pick(midweek, 'exam')).toBe('[12] [15 16 17 18 19] [22]')
  })

  it('starts the week where the school does', () => {
    expect(month(2027, 2)).toMatchObject({ lead: 1 })
    expect(month(2027, 2, { weekStart: 1 })).toMatchObject({ lead: 0 })
  })

  it('says where an exam run goes on when it crosses the month', () => {
    const exams = [{ title: 'Winter term exams', start: '2027-01-28', end: '2027-02-04' }]
    expect(plain(month(2027, 1, { closures: [], exams }).note)).toBe('Winter term exams from 28')
    expect(plain(month(2027, 2, { closures: [], exams }).note)).toBe('Winter term exams to 4')
  })
})

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const winter: TermOptions = { name: 'Winter term', start: '2026-11-30', end: '2027-02-26', today: '2027-02-10', formatWeekday: (iso) => WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]! }
const term = (more: Partial<TermOptions> = {}, d: Partial<SchoolDates> = {}) => termWeeks({ ...dates, ...d }, { ...winter, ...more })

describe('termWeeks', () => {
  it('numbers the weeks as the school counts them, a break carrying none', () => {
    const model = term()
    expect(model.weeks.map((week) => week.number)).toEqual([1, 2, 3, undefined, undefined, 4, 5, 6, 7, 8, 9, 10, 11])
    expect(model).toMatchObject({ count: 11, schoolDays: 51, done: 41, left: 9, current: 10 })
    expect(model.weeks[10]).toMatchObject({ start: '2027-02-08', number: 9 })
  })

  it('says what shapes each week in one line, as the design does', () => {
    expect(term().weeks.map((week) => plain(week.note))).toEqual([
      'First day of winter term, Monday',
      '',
      'Last week before winter break',
      'Winter break',
      'Winter break',
      'Back on Monday',
      '',
      'Martin Luther King Jr. Day, Monday',
      '',
      '',
      'Winter term exams begin Friday, English first',
      'Presidents’ Day Monday · Math, Spanish, Science · staff learning day Friday',
      'History Monday · conference day Wednesday · last day Friday',
    ])
  })

  it('marks each day once, by the same dates as the year', () => {
    const [week] = term().weeks.slice(11)
    expect(week!.days.map((day) => (day.closed ? 'closed' : day.exam ? 'exam' : 'open'))).toEqual(['closed', 'exam', 'exam', 'exam', 'closed'])
  })

  it('knows the days are all ahead or behind when today is outside the term', () => {
    expect(term({ today: '2026-11-20' })).toMatchObject({ done: 0, left: 51 })
    expect(term({ today: '2027-03-05' })).toMatchObject({ done: 51, left: 0 })
    expect(term({ today: '2027-03-05' })).not.toHaveProperty('current')
  })

  it('keeps today’s week on the weekend, and follows a school week that starts on Sunday', () => {
    expect(term({ today: '2027-02-13' }).current).toBe(10)
    const [week] = term({ start: '2026-11-29' }, { weekend: [6] }).weeks
    expect(week!.days).toHaveLength(6)
    expect(week).toMatchObject({ start: '2026-11-29', number: 1 })
  })

  it('marks the days before a term that starts midweek, and doesn’t count them', () => {
    const model = term({ start: '2026-12-02' })
    expect(model.weeks[0]!.days.map((day) => day.outside)).toEqual([true, true, false, false, false])
    expect(model.schoolDays).toBe(49)
  })
})
