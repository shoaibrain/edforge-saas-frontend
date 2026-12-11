// swap: @aibrains/shared-types 0.115.0 — the types declared here mirror shapes not yet published.
// On the bump, delete them and re-export the same names from '@aibrains/shared-types'.
import type {
  BellScheduleResponseDto as PublishedBellScheduleResponseDto,
  CreateBellScheduleDto as PublishedCreateBellScheduleDto,
  SectionTimetableQueryDto as PublishedSectionTimetableQueryDto,
  SectionTimetableResponseDto as PublishedSectionTimetableResponseDto,
  ShiftBellDto,
  ShiftProfileResponseDto as PublishedShiftProfileResponseDto,
  UpdateCalendarDateDto as PublishedUpdateCalendarDateDto,
} from '@aibrains/shared-types'

export type {
  ScheduleDayType,
  PeriodType,
  ClassPeriodDto,
  ShiftBellSource,
  ShiftBellPeriodDto,
  ShiftBellDto,
  ShiftClassification,
  ClassPeriodType,
  CreateClassPeriodDto,
  UpdateClassPeriodDto,
  ClassPeriodResponseDto,
  TimetableBellDto,
  TimetableCoverDto,
  TimetablePeriodDto,
} from '@aibrains/shared-types'

/** A bell with grades is a shift for those grades; a bell without is school-wide. */
export type CreateBellScheduleDto = PublishedCreateBellScheduleDto & {
  gradeLevels?: string[]
}

export type UpdateBellScheduleDto = Partial<CreateBellScheduleDto>

export type BellScheduleResponseDto = PublishedBellScheduleResponseDto & {
  gradeLevels?: string[]
}

export type ShiftGradeBellDto = {
  gradeLevels: string[]
  bell: ShiftBellDto
}

export type ShiftProfileResponseDto = PublishedShiftProfileResponseDto & {
  gradeLevel?: string
  gradeBells?: ShiftGradeBellDto[]
}

/** `bellScheduleId: null` clears the date's own bell, so the default bell applies again. */
export type UpdateCalendarDateDto = Omit<PublishedUpdateCalendarDateDto, 'bellScheduleId'> & {
  bellScheduleId?: string | null
}

export type BulkUpdateCalendarDatesDto = (
  | { dates: string[]; from?: never; to?: never }
  | { from: string; to: string; dates?: never }
) & {
  updates: UpdateCalendarDateDto
}

/** `skipped` counts every day not updated: no calendar row, or its write failed. */
export type BulkUpdateCalendarDatesResponse = {
  updated: number
  skipped: number
}

export type CalendarBlockDeleteResponse = {
  deletedChildren: number
}

export type SectionTimetableQueryDto = PublishedSectionTimetableQueryDto & {
  scope?: 'school'
  limit?: number
  cursor?: string
}

export type TeacherLoadDto = {
  staffId: string
  name?: string
  periods: number
  covering: number
}

export type SectionTimetableResponseDto = PublishedSectionTimetableResponseDto & {
  teacherLoad?: TeacherLoadDto[]
  nextCursor?: string
}
