import type { BellScheduleResponseDto, ShiftProfileResponseDto } from '@edforge/types/scheduling'

type Row = [name: string, start: string, end: string, type?: string]

const periods = (rows: Row[]) =>
  rows.map(([name, startTime, endTime, type = 'instructional'], i) => ({
    classPeriodId: null,
    name,
    startTime,
    endTime,
    periodType: type as 'instructional',
    isAcademic: type === 'instructional',
    order: i + 1,
  }))

const MORNING: Row[] = [
  ['Period 1', '06:00', '06:40'],
  ['Period 2', '06:40', '07:20'],
  ['Period 3', '07:20', '08:00'],
  ['Break', '08:00', '08:30', 'recess'],
  ['Period 4', '08:30', '09:10'],
  ['Period 5', '09:10', '09:50'],
  ['Period 6', '09:50', '10:30'],
]
const DAY: Row[] = [
  ['Period 1', '10:00', '11:00'],
  ['Period 2', '11:00', '12:00'],
  ['Lunch', '12:00', '12:30', 'lunch'],
  ['Period 3', '12:30', '14:00'],
  ['Period 4', '14:00', '16:00'],
]
const EXAM: Row[] = [
  ['Sitting 1', '09:00', '11:00'],
  ['Sitting 2', '11:30', '13:00'],
]

const base = { date: '2026-06-01', isInstructionalDay: true, dayOfWeek: 'Monday', reason: 'regular' }

export const GRADED: ShiftProfileResponseDto = {
  ...base,
  classification: 'regular',
  bell: { bellScheduleId: 'bell-day', name: 'Day shift', dayType: 'regular', source: 'effective_default', periods: periods(DAY) },
  gradeBells: [{ gradeLevels: ['PG', 'NUR'], bell: { bellScheduleId: 'bell-morning', name: 'Morning shift', dayType: 'regular', source: 'effective_default', periods: periods(MORNING) } }],
} as ShiftProfileResponseDto

export const EXAM_DAY: ShiftProfileResponseDto = {
  ...base,
  classification: 'exam_day',
  bell: { bellScheduleId: 'bell-exam', name: 'Exam day', dayType: 'testing', source: 'calendar_date', periods: periods(EXAM) },
  gradeBells: [],
} as ShiftProfileResponseDto

export const HOLIDAY: ShiftProfileResponseDto = { ...base, isInstructionalDay: false, classification: 'holiday', reason: 'holiday', bell: null, gradeBells: [] } as ShiftProfileResponseDto
export const WEEKEND: ShiftProfileResponseDto = { ...base, dayOfWeek: 'Saturday', isInstructionalDay: false, classification: 'weekend', reason: 'weekend', bell: null } as ShiftProfileResponseDto

const classPeriods = (rows: Row[]) =>
  rows.map(([classPeriodName, startTime, endTime, type = 'instructional'], i) => ({
    classPeriodName,
    startTime,
    endTime,
    periodNumber: i + 1,
    periodType: type,
    durationMinutes: 40,
    isAcademic: type === 'instructional',
  }))

const bell = (over: Partial<BellScheduleResponseDto>): BellScheduleResponseDto =>
  ({
    schoolId: 'school-hill',
    tenantId: 'tenant',
    totalInstructionalTime: 300,
    classPeriods: [],
    effectiveDate: '2026-01-01',
    isActive: true,
    isDefault: false,
    dayType: 'regular',
    periodCount: 6,
    instructionalPeriodCount: 6,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...over,
  }) as BellScheduleResponseDto

export const BELLS: BellScheduleResponseDto[] = [
  bell({ bellScheduleId: 'bell-day', bellScheduleName: 'Day shift', startTime: '10:00', endTime: '16:00', isDefault: true, classPeriods: classPeriods(DAY) as never, instructionalPeriodCount: 4 }),
  bell({ bellScheduleId: 'bell-morning', bellScheduleName: 'Morning shift', startTime: '06:00', endTime: '10:30', gradeLevels: ['PG', 'NUR'], classPeriods: classPeriods(MORNING) as never }),
  bell({ bellScheduleId: 'bell-exam', bellScheduleName: 'Exam day', dayType: 'testing', startTime: '09:00', endTime: '13:00', classPeriods: classPeriods(EXAM) as never, instructionalPeriodCount: 2 }),
  bell({ bellScheduleId: 'bell-next', bellScheduleName: 'Next year day', startTime: '09:30', endTime: '15:30', isDefault: true, effectiveDate: '2027-04-14' }),
  bell({ bellScheduleId: 'bell-old', bellScheduleName: 'Old shift', endDate: '2025-12-31', gradeLevels: ['9'] }),
]
