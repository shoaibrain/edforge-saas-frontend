/**
 * A PABSON school's periods (plan §10.1): Lower and Upper diverge at P3
 * (Lower P3 11:35–12:15, Upper P3 11:45–12:30), a Fri set, one period with
 * no set, and the academic bell schedule. Class periods come in a shuffled
 * order so the view has to sort them by the clock.
 */
type Type = 'instructional' | 'recess' | 'lunch' | 'assembly'

let next = 0
const period = (periodSet: string | undefined, classPeriodName: string, startTime: string, endTime: string, periodType: Type = 'instructional') => ({
  periodId: `p-${++next}`,
  schoolId: 'school-hill',
  tenantId: 't',
  classPeriodName,
  startTime,
  endTime,
  durationMinutes: 0,
  sortOrder: 20 - next,
  periodType,
  ...(periodSet !== undefined && { periodSet }),
  isAcademic: periodType === 'instructional',
  createdAt: '2026-04-14T00:00:00Z',
  updatedAt: '2026-04-14T00:00:00Z',
})

export const UPPER = [
  period('Upper', 'Period 7', '15:15', '16:00'),
  period('Upper', 'Period 1', '10:00', '10:45'),
  period('Upper', 'Period 2', '10:45', '11:30'),
  period('Upper', 'Recess', '11:30', '11:45', 'recess'),
  period('Upper', 'Period 3', '11:45', '12:30'),
  period('Upper', 'Period 4', '12:30', '13:15'),
  period('Upper', 'Lunch', '13:15', '13:45', 'lunch'),
  period('Upper', 'Period 5', '13:45', '14:30'),
  period('Upper', 'Period 6', '14:30', '15:15'),
]

export const LOWER = [
  period('Lower', 'Period 3', '11:35', '12:15'),
  period('Lower', 'Period 1', '10:00', '10:45'),
  period('Lower', 'Period 2', '10:45', '11:30'),
  period('Lower', 'Recess', '11:30', '11:35', 'recess'),
  period('Lower', 'Period 4', '12:15', '12:55'),
  period('Lower', 'Lunch', '12:55', '13:25', 'lunch'),
  period('Lower', 'Period 5', '13:25', '14:05'),
  period('Lower', 'Period 6', '14:05', '14:30'),
]

export const FRI = [
  period('Fri', 'Period 1', '10:00', '10:40'),
  period('Fri', 'Period 2', '10:40', '11:20'),
  period('Fri', 'Period 3', '11:20', '12:00'),
]

export const NO_SET = [period(undefined, 'Assembly', '09:45', '10:00', 'assembly'), period('', 'Club hour', '14:30', '15:10')]

export const CLASS_PERIODS = [...UPPER, ...FRI, ...NO_SET, ...LOWER]

const bellPeriod = (periodNumber: number, classPeriodName: string, startTime: string, endTime: string, periodType: Type = 'instructional', dayOfWeek?: string[]) => ({
  classPeriodName,
  periodNumber,
  startTime,
  endTime,
  durationMinutes: 45,
  periodType,
  isAcademic: periodType === 'instructional',
  ...(dayOfWeek && { dayOfWeek }),
})

const SUN_THU = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday']

export const BELL_ACADEMIC = {
  bellScheduleId: 'bell-academic',
  bellScheduleName: 'Regular day',
  isDefault: true,
  classPeriods: [
    bellPeriod(1, 'Period 1', '10:00', '10:45', 'instructional', SUN_THU),
    bellPeriod(2, 'Recess', '10:45', '11:00', 'recess', SUN_THU),
    bellPeriod(3, 'Period 2', '11:00', '11:45', 'instructional', SUN_THU),
  ],
}

export const BELL_EXAM = {
  bellScheduleId: 'bell-exam',
  bellScheduleName: 'Exam day',
  isDefault: false,
  classPeriods: [bellPeriod(1, 'Sitting 1', '10:00', '13:00'), bellPeriod(2, 'Sitting 2', '13:30', '14:30')],
}
