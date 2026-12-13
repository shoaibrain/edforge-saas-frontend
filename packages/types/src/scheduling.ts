/**
 * Scheduling types for the shell, re-exported from `@aibrains/shared-types`
 * 0.115.0, plus the two client-only bulk-update shapes the package does not
 * declare (the server returns `{ updated, skipped }` inline, and the client
 * narrows the body to "dates or a range, never both").
 */
import type { UpdateCalendarDateDto } from '@aibrains/shared-types'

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
  CreateBellScheduleDto,
  UpdateBellScheduleDto,
  BellScheduleResponseDto,
  ShiftProfileResponseDto,
  SectionTimetableQueryDto,
  TeacherLoadDto,
  SectionTimetableResponseDto,
  CalendarBlockDeleteResponse,
} from '@aibrains/shared-types'

export type { UpdateCalendarDateDto }

/** The dates to update: a list, or a range `from`..`to`, never both. */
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
