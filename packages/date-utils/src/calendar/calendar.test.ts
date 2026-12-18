import { describe, expect, it } from 'vitest'
import { getBsMonthNames } from '@aibrains/shared-types'
import { getDaysInBSMonth } from '../converter'
import {
  adMonthShort,
  bsMonthMatrix,
  bsMonthName,
  minutesOf,
  nepaliClock,
  nepaliDayPart,
  nowPeriod,
  periodClock,
  periodClockLabel,
  periodDay,
  schoolWeek,
  weekdayName,
  type TimetablePeriod,
  type TimetableSection,
} from '.'

describe('bsMonthMatrix', () => {
  it('lays out a 32-day month (Ashadh 2083) from a Sunday start', () => {
    const weeks = bsMonthMatrix(2083, 3, 0)
    expect(weeks).toHaveLength(5)
    expect(weeks.every((w) => w.length === 7)).toBe(true)
    const cells = weeks.flat()
    const inMonth = cells.filter((c) => c.inMonth)
    expect(inMonth).toHaveLength(32)
    expect(inMonth[0]).toEqual({ bs: { year: 2083, month: 3, day: 1 }, ad: '2026-06-15', inMonth: true, weekday: 1 })
    expect(inMonth[31]).toMatchObject({ bs: { day: 32 }, ad: '2026-07-16', weekday: 4 })
    expect(cells[0]).toMatchObject({ bs: { year: 2083, month: 2, day: 31 }, ad: '2026-06-14', inMonth: false, weekday: 0 })
    expect(cells.slice(-2).map((c) => c.bs)).toEqual([
      { year: 2083, month: 4, day: 1 },
      { year: 2083, month: 4, day: 2 },
    ])
    expect(weeks.map((w) => w[6].weekday)).toEqual([6, 6, 6, 6, 6])
  })

  it('lays out a 29-day month (Poush 2084) with the previous month leading in', () => {
    const cells = bsMonthMatrix(2084, 9, 0).flat()
    const inMonth = cells.filter((c) => c.inMonth)
    expect(inMonth).toHaveLength(29)
    expect(inMonth[0]).toMatchObject({ ad: '2027-12-16', weekday: 4 })
    expect(inMonth[28]).toMatchObject({ bs: { year: 2084, month: 9, day: 29 }, ad: '2028-01-13' })
    const mangsirDays = getDaysInBSMonth(2084, 8)
    expect(cells.slice(0, 4).map((c) => c.bs.day)).toEqual([mangsirDays - 3, mangsirDays - 2, mangsirDays - 1, mangsirDays])
    expect(cells.slice(-2).map((c) => c.bs)).toEqual([
      { year: 2084, month: 10, day: 1 },
      { year: 2084, month: 10, day: 2 },
    ])
  })

  it('counts AD days across a year boundary and starts a week on Monday when asked', () => {
    const weeks = bsMonthMatrix(2083, 8, 1)
    // 1 Mangsir 2083 is Tuesday 17 Nov 2026: a Monday week leads in with 30 Kartik.
    expect(weeks[0][0]).toMatchObject({ bs: { month: 7, day: 30 }, ad: '2026-11-16', weekday: 1, inMonth: false })
    expect(weeks[0][1]).toMatchObject({ bs: { month: 8, day: 1 }, ad: '2026-11-17', weekday: 2, inMonth: true })
    const poushCells = bsMonthMatrix(2083, 9, 0).flat().filter((c) => c.inMonth)
    expect(poushCells.map((c) => c.ad)).toContain('2027-01-01')
  })

  it('returns no weeks outside the converter range', () => {
    expect(bsMonthMatrix(1999, 1)).toEqual([])
    expect(bsMonthMatrix(2083, 13)).toEqual([])
  })
})

describe('schoolWeek', () => {
  it('runs Sunday to Saturday with Saturday as the weekly day off', () => {
    expect(schoolWeek([0, 1, 2, 3, 4, 5])).toEqual([
      { weekday: 0, off: false },
      { weekday: 1, off: false },
      { weekday: 2, off: false },
      { weekday: 3, off: false },
      { weekday: 4, off: false },
      { weekday: 5, off: false },
      { weekday: 6, off: true },
    ])
  })

  it('starts on the school week start', () => {
    expect(schoolWeek([1, 2, 3, 4, 5], 1).map((d) => [d.weekday, d.off])).toEqual([
      [1, false], [2, false], [3, false], [4, false], [5, false], [6, true], [0, true],
    ])
  })
})

const P = (periodId: string, start: string, end: string, periodSet: string, periodType = 'instructional', name = periodId): TimetablePeriod => ({
  periodId, classPeriodName: name, startTime: start, endTime: end, periodSet, periodType,
})

const PERIODS: TimetablePeriod[] = [
  P('u1', '10:00', '10:45', 'Upper'),
  P('u2', '10:45', '11:30', 'Upper'),
  P('ur', '11:30', '11:45', 'Upper', 'recess', 'Recess'),
  P('u3', '11:45', '12:30', 'Upper'),
  P('u4', '12:30', '13:15', 'Upper'),
  P('ul', '13:15', '13:45', 'Upper', 'lunch', 'Lunch'),
  P('u5', '13:45', '14:30', 'Upper'),
  P('f1', '10:00', '10:40', 'Fri'),
  P('f2', '10:40', '11:20', 'Fri'),
]

const SECTIONS: TimetableSection[] = [
  { id: 'eng', subject: 'English', teacher: 'Sushila Rai', room: 'Room 12', meetings: [{ dayOfWeek: 2, classPeriodId: 'u1' }, { dayOfWeek: 5, classPeriodId: 'f1' }] },
  { id: 'sci', subject: 'Science', teacher: 'Bimala Karki', room: 'Lab 2', meetings: [{ dayOfWeek: 2, classPeriodId: 'u3' }] },
  { id: 'mat', subject: 'Maths', teacher: 'Ramesh Adhikari', room: 'Room 12', meetings: [{ dayOfWeek: 2, classPeriodId: 'u2' }, { dayOfWeek: 2, classPeriodId: 'u3' }] },
]

describe('periodDay', () => {
  it('orders the day by time with numbered periods, breaks between them, free periods and clashes', () => {
    const rows = periodDay(SECTIONS, PERIODS, 2)
    expect(rows.map((r) => (r.kind === 'break' ? r.name : r.number))).toEqual([1, 2, 'Recess', 3, 4, 'Lunch', 5])
    const third = rows[3]
    expect(third.kind === 'period' && third.sections.map((s) => s.id)).toEqual(['sci', 'mat'])
    const fourth = rows[4]
    expect(fourth.kind === 'period' && fourth.sections).toEqual([])
    expect(rows[2]).toMatchObject({ kind: 'break', periodType: 'recess', minutes: 15 })
  })

  it('takes Friday’s own period set', () => {
    const rows = periodDay(SECTIONS, PERIODS, 5)
    expect(rows.map((r) => r.periodId)).toEqual(['f1', 'f2'])
  })

  it('is empty on a day nobody meets unless a period set is named', () => {
    expect(periodDay(SECTIONS, PERIODS, 6)).toEqual([])
    expect(periodDay(SECTIONS, PERIODS, 6, { periodSet: 'Fri' })).toHaveLength(2)
  })
})

describe('nowPeriod', () => {
  const rows = periodDay(SECTIONS, PERIODS, 2)

  it('finds the current period, the elapsed share and the minutes left', () => {
    const now = nowPeriod(rows, '12:05')
    expect(now?.index).toBe(3)
    expect(now?.minutesLeft).toBe(25)
    expect(now?.elapsed).toBeCloseTo(20 / 45)
  })

  it('reads a Date in the school time zone', () => {
    // 06:20 UTC is 12:05 in Kathmandu (+05:45).
    expect(nowPeriod(rows, new Date('2026-12-01T06:20:00Z'), 'Asia/Kathmandu')?.index).toBe(3)
  })

  it('returns null before school and at the end of the last period', () => {
    expect(nowPeriod(rows, '09:00')).toBeNull()
    expect(nowPeriod(rows, '14:30')).toBeNull()
  })
})

describe('names', () => {
  it('uses the common-usage spellings and short Nepali weekdays without बार', () => {
    expect(bsMonthName(1, 'en')).toBe('Baishakh')
    expect([6, 9, 11].map((m) => bsMonthName(m, 'ne'))).toEqual(['असोज', 'पुष', 'फागुन'])
    expect(weekdayName(0, 'ne', 'short')).toBe('आइत')
    expect(weekdayName(6, 'ne')).toBe('शनिबार')
    expect(weekdayName(2, 'en', 'short')).toBe('Tue')
    expect([adMonthShort(11, 'en'), adMonthShort(12, 'ne')]).toEqual(['Nov', 'डिसे'])
  })

  it('has two-letter weekday headers for a picker grid', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((d) => weekdayName(d, 'en', 'narrow')).join(' ')).toBe('Su Mo Tu We Th Fr Sa')
    expect([0, 1, 2, 3, 4, 5, 6].map((d) => weekdayName(d, 'ne', 'narrow'))).toEqual(['आ', 'सो', 'मं', 'बु', 'बि', 'शु', 'श'])
    expect(weekdayName(7, 'ne-NP', 'narrow')).toBe('आ')
    expect(bsMonthName(8, 'en', 'narrow')).toBe('Man')
  })

  it('spells each month one way, as shared-types does, with Ashadh and Ashwin apart when short (#752 CAL-11)', () => {
    const long = Array.from({ length: 12 }, (_, i) => bsMonthName(i + 1, 'en'))
    expect(long).toEqual(getBsMonthNames('en'))
    expect([bsMonthName(3, 'en', 'short'), bsMonthName(6, 'en', 'short')]).toEqual(['Asa', 'Asw'])
    const short = Array.from({ length: 12 }, (_, i) => bsMonthName(i + 1, 'en', 'short'))
    expect(new Set(short).size).toBe(12)
  })

  it('prints a period time on the school clock', () => {
    expect(periodClock('13:45')).toBe('1:45')
    expect(periodClock('10:00:00')).toBe('10:00')
    expect(periodClock('12:30')).toBe('12:30')
  })

  it('names the day half in English and leads with the day part in Nepali (W-7)', () => {
    expect(periodClockLabel('06:55', 'en')).toBe('6:55 AM')
    expect(periodClockLabel('14:25', 'en')).toBe('2:25 PM')
    expect(periodClockLabel('12:00', 'en')).toBe('12:00 PM')
    expect(periodClockLabel('00:10', 'en-GB')).toBe('12:10 AM')
    expect(periodClockLabel('10:00', 'ne')).toBe('बिहान १०:००')
    expect(periodClockLabel('14:25', 'ne')).toBe('दिउँसो २:२५')
    expect(periodClockLabel('14:25:00', 'ne-NP')).toBe('दिउँसो २:२५')
    expect(periodClockLabel('nope', 'en')).toBe('nope')
    expect(periodClockLabel('nope', 'ne')).toBe('nope')
  })

  it('splits the Nepali day at 4 AM, noon, 5 PM and 8 PM', () => {
    const at = (time: string) => nepaliClock(minutesOf(time))
    expect(at('03:59')).toBe('राति ३:५९')
    expect(at('04:00')).toBe('बिहान ४:००')
    expect(at('11:59')).toBe('बिहान ११:५९')
    expect(at('12:00')).toBe('दिउँसो १२:००')
    expect(at('16:59')).toBe('दिउँसो ४:५९')
    expect(at('17:00')).toBe('साँझ ५:००')
    expect(at('19:59')).toBe('साँझ ७:५९')
    expect(at('20:00')).toBe('राति ८:००')
    expect(at('23:59')).toBe('राति ११:५९')
    expect(at('00:00')).toBe('राति १२:००')
    expect(at('24:00')).toBe('राति १२:००')
    expect(nepaliDayPart(-1)).toBe('राति')
  })
})
