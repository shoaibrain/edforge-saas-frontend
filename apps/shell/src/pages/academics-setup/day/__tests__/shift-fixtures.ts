import type { BellScheduleResponseDto, ClassPeriodResponseDto } from '@edforge/types/scheduling'

type Row = [name: string, start: string, end: string, id: string | null, type?: string]

const blocks = (rows: Row[], days?: string[]) =>
  rows.map(([classPeriodName, startTime, endTime, id, type = 'instructional'], i) => ({
    classPeriodName,
    ...(id && { classPeriodId: id }),
    startTime,
    endTime,
    periodNumber: i + 1,
    periodType: type,
    durationMinutes: 40,
    isAcademic: type === 'instructional',
    ...(days && { dayOfWeek: days }),
  }))

const bell = (over: Partial<BellScheduleResponseDto>): BellScheduleResponseDto =>
  ({
    schoolId: 'school-hill',
    tenantId: 'tenant',
    totalInstructionalTime: 240,
    classPeriods: [],
    effectiveDate: '2026-01-01',
    isActive: true,
    isDefault: false,
    dayType: 'regular',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...over,
  }) as BellScheduleResponseDto

export const MORNING_ROWS: Row[] = [
  ['Period 1', '06:00', '06:40', 'cp-m1'],
  ['Period 2', '06:40', '07:20', 'cp-m2'],
  ['Period 3', '07:20', '08:00', 'cp-m3'],
  ['Break', '08:00', '08:30', null, 'recess'],
  ['Period 4', '08:30', '09:10', 'cp-m4'],
]

export const MORNING = bell({
  bellScheduleId: 'bell-morning',
  bellScheduleName: 'Morning shift',
  startTime: '06:00',
  endTime: '09:10',
  gradeLevels: ['PG', 'NUR'],
  classPeriods: blocks(MORNING_ROWS, ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday']) as never,
})

export const DAY = bell({
  bellScheduleId: 'bell-day',
  bellScheduleName: 'Day shift',
  startTime: '10:00',
  endTime: '12:00',
  isDefault: true,
  classPeriods: blocks([
    ['Period 1', '10:00', '11:00', 'cp-d1'],
    ['Period 2', '11:00', '12:00', 'cp-d2'],
  ]) as never,
})

export const LATE = bell({
  bellScheduleId: 'bell-late',
  bellScheduleName: 'Late shift',
  startTime: '12:00',
  endTime: '14:00',
  gradeLevels: ['9', '2'],
  classPeriods: blocks([['Late 1', '12:00', '14:00', 'cp-l1']]) as never,
})

export const EXAM = bell({
  bellScheduleId: 'bell-exam',
  bellScheduleName: 'Exam day',
  dayType: 'testing',
  gradeLevels: ['2'],
  classPeriods: blocks([['Sitting 1', '09:00', '11:00', null]]) as never,
})

export const BELLS = [DAY, MORNING, LATE, EXAM]

const period = (periodId: string, classPeriodName: string, startTime: string, endTime: string, sortOrder: number, periodSet?: string): ClassPeriodResponseDto =>
  ({
    periodId,
    schoolId: 'school-hill',
    tenantId: 'tenant',
    classPeriodName,
    startTime,
    endTime,
    durationMinutes: 40,
    sortOrder,
    periodType: 'instructional',
    isAcademic: true,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...(periodSet && { periodSet }),
  }) as ClassPeriodResponseDto

export const PERIODS: ClassPeriodResponseDto[] = [
  period('cp-m1', 'Period 1', '06:00', '06:40', 0, 'Morning shift'),
  period('cp-m2', 'Period 2', '06:40', '07:20', 1, 'Morning shift'),
  period('cp-m3', 'Period 3', '07:20', '08:00', 2, 'Morning shift'),
  period('cp-m4', 'Period 4', '08:30', '09:10', 3, 'Morning shift'),
  period('cp-d1', 'Period 1', '10:00', '11:00', 0),
  period('cp-d2', 'Period 2', '11:00', '12:00', 1),
  period('cp-l1', 'Late 1', '12:00', '14:00', 0, 'Late shift'),
]
