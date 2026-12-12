import type { BellScheduleResponseDto, ShiftProfileResponseDto } from '@edforge/types/scheduling'
import type { CourseGrades, SummaryClassroom } from '../grades'

const period = (name: string, startTime: string, endTime: string, order: number) => ({
  classPeriodId: null,
  name,
  startTime,
  endTime,
  periodType: 'instructional' as const,
  isAcademic: true,
  order,
})

export const PROFILE: ShiftProfileResponseDto = {
  date: '2026-06-01',
  classification: 'regular',
  isInstructionalDay: true,
  dayOfWeek: 'Monday',
  reason: 'regular',
  bell: { bellScheduleId: 'bell-day', name: 'Day shift', dayType: 'regular', source: 'effective_default', periods: [period('P1', '10:00', '11:00', 1), period('P6', '15:00', '16:00', 2)] },
  gradeBells: [
    {
      gradeLevels: ['PG', 'NUR'],
      bell: { bellScheduleId: 'bell-morning', name: 'Morning shift', dayType: 'regular', source: 'effective_default', periods: [period('P1', '06:00', '07:00', 1), period('P4', '09:30', '10:30', 2)] },
    },
  ],
} as ShiftProfileResponseDto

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
  bell({ bellScheduleId: 'bell-morning', bellScheduleName: 'Morning shift', startTime: '06:00', endTime: '10:30', gradeLevels: ['PG', 'NUR'] }),
  bell({ bellScheduleId: 'bell-day', bellScheduleName: 'Day shift', startTime: '10:00', endTime: '16:00', isDefault: true }),
  bell({ bellScheduleId: 'bell-exam', bellScheduleName: 'Exam day', dayType: 'testing', gradeLevels: ['10'] }),
  bell({ bellScheduleId: 'bell-old', bellScheduleName: 'Old shift', endDate: '2025-12-31', gradeLevels: ['9'] }),
]

export const COURSES: CourseGrades[] = [
  { courseId: 'c-nur', gradeLevels: ['NUR'] },
  { courseId: 'c-12', gradeLevels: ['1', '2'] },
  { courseId: 'c-none' },
]

export const CLASSROOMS: SummaryClassroom[] = [
  { sectionId: 's-na', sectionName: 'Nursery A', sectionNumber: 'A', courseId: 'c-nur', primaryTeacherId: 't-1', primaryTeacherName: 'Teacher One', studentCount: 21 },
  { sectionId: 's-nb', sectionName: 'Nursery B', sectionNumber: 'B', courseId: 'c-nur', studentCount: 20 },
  { sectionId: 's-12', sectionName: 'Class 1-2 A', sectionNumber: 'A', courseId: 'c-12', primaryTeacherId: 't-2', studentCount: 27 },
  { sectionId: 's-x', sectionName: 'Club', sectionNumber: '01', courseId: 'c-none', primaryTeacherId: 't-3', studentCount: 9 },
]
