import { describe, expect, it } from 'vitest'
import type {
  BellScheduleResponseDto,
  BulkUpdateCalendarDatesDto,
  BulkUpdateCalendarDatesResponse,
  CalendarBlockDeleteResponse,
  ClassPeriodResponseDto,
  CreateBellScheduleDto,
  SectionTimetableQueryDto,
  SectionTimetableResponseDto,
  ShiftProfileResponseDto,
  TeacherLoadDto,
  UpdateBellScheduleDto,
  UpdateCalendarDateDto,
} from './scheduling'

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

export type ShapeParity = [
  Expect<Equal<BulkUpdateCalendarDatesResponse, { updated: number; skipped: number }>>,
  Expect<Equal<CalendarBlockDeleteResponse, { deletedChildren: number }>>,
  Expect<Equal<TeacherLoadDto, { staffId: string; name?: string; periods: number; covering: number }>>,
  Expect<Equal<CreateBellScheduleDto['gradeLevels'], string[] | undefined>>,
  Expect<Equal<UpdateBellScheduleDto['gradeLevels'], string[] | undefined>>,
  Expect<Equal<BellScheduleResponseDto['gradeLevels'], string[] | undefined>>,
  Expect<Equal<UpdateCalendarDateDto['bellScheduleId'], string | null | undefined>>,
  Expect<Equal<ClassPeriodResponseDto['periodSet'], string | undefined>>,
  Expect<Equal<SectionTimetableQueryDto['scope'], 'school' | undefined>>,
  Expect<Equal<SectionTimetableResponseDto['coverUnavailable'], true | undefined>>,
  Expect<Equal<NonNullable<ShiftProfileResponseDto['bell']>['source'], 'calendar_date' | 'effective_default' | 'class_periods'>>,
]

const bell = {
  bellScheduleId: 'bell-1',
  name: 'Upper shift',
  dayType: 'regular',
  source: 'effective_default',
  periods: [
    { classPeriodId: 'cp-1', name: 'Period 1', startTime: '10:00', endTime: '10:45', periodType: 'instructional', isAcademic: true, order: 1 },
    { classPeriodId: null, name: 'Lunch', startTime: '12:15', endTime: '12:45', periodType: 'lunch', isAcademic: false, order: 2 },
  ],
} satisfies NonNullable<ShiftProfileResponseDto['bell']>

const shiftProfile = {
  date: '2026-12-14',
  classification: 'regular',
  isInstructionalDay: true,
  dayOfWeek: 'monday',
  reason: 'default bell',
  bell,
  gradeBells: [{ gradeLevels: ['1', '2'], bell: { ...bell, bellScheduleId: 'bell-2', name: 'Lower shift', source: 'calendar_date' } }],
} satisfies ShiftProfileResponseDto

const bellCreate = {
  bellScheduleName: 'Upper shift',
  dayType: 'regular',
  classPeriods: [
    { classPeriodName: 'Period 1', classPeriodId: 'cp-1', periodNumber: 1, periodType: 'instructional', startTime: '10:00', endTime: '10:45', durationMinutes: 45, isAcademic: true },
  ],
  startTime: '10:00',
  endTime: '15:00',
  gradeLevels: ['6', '7', '8'],
  effectiveDate: '2026-12-01',
  isDefault: false,
  isActive: true,
} satisfies CreateBellScheduleDto

const bulkByRange = { from: '2026-12-14', to: '2026-12-18', updates: { bellScheduleId: 'bell-exam' } } satisfies BulkUpdateCalendarDatesDto
const bulkByDates = { dates: ['2026-12-14'], updates: { bellScheduleId: null } } satisfies BulkUpdateCalendarDatesDto
// @ts-expect-error a bulk update names dates or a range, never both
const bulkBoth: BulkUpdateCalendarDatesDto = { dates: ['2026-12-14'], from: '2026-12-14', to: '2026-12-15', updates: {} }

const timetableQuery = { schoolId: 'school-1', view: 'timetable', scope: 'school', limit: 200, cursor: 'c1' } satisfies SectionTimetableQueryDto

const timetable = {
  date: '2026-12-14',
  schoolId: 'school-1',
  isSchoolDay: true,
  bell: { bellScheduleId: 'bell-1', name: 'Upper shift', dayType: 'regular', source: 'effective_default' },
  periods: [
    {
      order: 1,
      classPeriodId: 'cp-1',
      periodName: 'Period 1',
      startTime: '10:00',
      endTime: '10:45',
      sectionId: 'sec-1',
      sectionName: 'Grade 6 A',
      courseName: 'Science',
      room: null,
      staff: [{ staffId: 'staff-1', name: 'Teacher One', role: 'primary' }],
      cover: null,
      attendanceTaken: null,
    },
  ],
  coverUnavailable: true,
  teacherLoad: [{ staffId: 'staff-1', name: 'Teacher One', periods: 5, covering: 1 }],
  nextCursor: 'c2',
} satisfies SectionTimetableResponseDto

describe('scheduling mirror types', () => {
  it('fixtures carry the server field names', () => {
    expect(shiftProfile.gradeBells[0].gradeLevels).toEqual(['1', '2'])
    expect(bellCreate.gradeLevels).toHaveLength(3)
    expect(bulkByRange.from <= bulkByRange.to).toBe(true)
    expect(bulkByDates.updates.bellScheduleId).toBeNull()
    expect(bulkBoth.updates).toEqual({})
    expect(timetableQuery.scope).toBe('school')
    expect(timetable.teacherLoad[0].periods).toBe(5)
    expect(timetable.nextCursor).toBe('c2')
  })
})
