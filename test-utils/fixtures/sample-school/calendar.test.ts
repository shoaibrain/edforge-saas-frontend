import { describe, expect, it } from 'vitest'
import {
  calendarBlockResponseSchema,
  calendarDateResponseSchema,
  classPeriodResponseSchema,
  gradingPeriodResponseSchema,
  invoiceResponseSchema,
  schoolCalendarResponseSchema,
  schoolLeaveListResponseSchema,
  sectionsSummaryResponseSchema,
  sectionTimetableRangeResponseSchema,
  sectionTimetableResponseSchema,
  shiftProfileResponseSchema,
} from '@aibrains/shared-types'
import { SAMPLE } from '.'
import {
  calendarBlockDtos,
  calendarDateDtos,
  classPeriodDtos,
  familyInvoices,
  gradingPeriodDtos,
  leaveDto,
  schoolCalendarDto,
  sectionsSummaryDto,
  shiftProfileDto,
  timetableDto,
  timetableRangeDto,
} from './calendar'

const { startDate, endDate } = SAMPLE.year
const today = SAMPLE.now.date

describe('the sample school’s calendar as API responses (published @aibrains/shared-types)', () => {
  it('the year, its days off, its dates and its terms', () => {
    schoolCalendarResponseSchema.parse(schoolCalendarDto())
    for (const block of calendarBlockDtos()) calendarBlockResponseSchema.parse(block)
    for (const date of calendarDateDtos(startDate, endDate)) calendarDateResponseSchema.parse(date)
    for (const term of gradingPeriodDtos()) gradingPeriodResponseSchema.parse(term)
  })
  it('the bell and every timetable read', () => {
    for (const period of classPeriodDtos()) classPeriodResponseSchema.parse(period)
    for (const date of [today, '2027-02-13', '2027-02-15']) shiftProfileResponseSchema.parse(shiftProfileDto(date))
    sectionTimetableResponseSchema.parse(timetableDto(today, 'school'))
    for (const persona of ['teacher', 'student', 'nurse']) {
      sectionTimetableResponseSchema.parse(timetableDto(today, 'me', persona))
      sectionTimetableRangeResponseSchema.parse(timetableRangeDto('2027-02-08', '2027-02-14', persona))
    }
    sectionsSummaryResponseSchema.parse(sectionsSummaryDto(today))
  })
  it('leave and a family’s bills', () => {
    schoolLeaveListResponseSchema.parse(leaveDto(startDate, endDate))
    for (const bill of familyInvoices()) invoiceResponseSchema.parse(bill)
  })
})

describe('the calendar tells the school’s own story', () => {
  it('has the year’s 185 school days', () => {
    expect(schoolCalendarDto().instructionalDays).toBe(185)
  })
  it('gives each of the 26 classes eight lessons, by staff on file', () => {
    const { periods } = timetableDto(today, 'school')
    expect(periods).toHaveLength(26 * 8)
    const staff = new Set(SAMPLE.staff.map((person) => person.id))
    expect(periods.every((period) => staff.has(period.staff[0]!.staffId))).toBe(true)
  })
  it('answers a teacher and a student with their own lessons, and everyone else with none', () => {
    expect(timetableDto(today, 'me', 'teacher').periods.map((period) => period.sectionName)).toEqual(['Grade 8 B', 'Grade 10 A', 'Grade 9 B', 'Grade 11 A', 'Grade 8 A'])
    expect(timetableDto(today, 'me', 'student').periods.map((period) => period.courseName)).toEqual(['Math', 'History', 'Spanish', 'Science', 'English', 'Computing', 'Health', 'Art'])
    expect(timetableDto(today, 'me', 'nurse').periods).toEqual([])
  })
  it('has no lessons on a day off', () => {
    expect(timetableDto('2027-02-15', 'school')).toMatchObject({ isSchoolDay: false, periods: [] })
  })
})
