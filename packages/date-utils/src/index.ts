/**
 * @edforge/date-utils
 *
 * Shared date utilities for the EdForge EMIS platform.
 * Provides Bikram Sambat (BS) ↔ Gregorian (AD) conversion,
 * locale-aware formatting, and React hooks/components.
 *
 * Sprint C0.a.3 — the BS lookup table that used to live locally
 * (`BS_MONTH_DAYS` in `constants.ts`) has been deleted. The
 * `@aibrains/shared-types` package is now the single source of truth
 * for the BS calendar table. This module wraps shared-types' raw
 * converter (`gregorianToBs` / `bsToGregorian`) inside the local
 * `adToBS` / `bsToAD` API so existing consumers don't move.
 */

// Types
export type { BSDate, CalendarSystem, DateDisplayOptions } from './types'

// Converter functions (local wrappers around @aibrains/shared-types)
export {
  adToBS,
  bsToAD,
  formatBSDate,
  formatBSShort,
  formatBSLong,
  formatDate,
  toBSString,
  toBSShort,
  isValidBSDate,
  getDaysInBSMonth,
} from './converter'

// Constants
export { BS_EPOCH_YEAR, AD_EPOCH_MS } from './constants'

// Authoritative BS API re-exported from @aibrains/shared-types, so any
// consumer that wants the canonical names + ISO-string API can pick
// them up from `@edforge/date-utils` directly (rather than depending on
// `@aibrains/shared-types` twice).
export {
  gregorianToBs,
  bsToGregorian,
  getBsMonthDays,
  getBsMonthNames,
  getBsYearDays,
  isBsYearSupported,
  getBsSupportedRange,
} from '@aibrains/shared-types'

// React hooks
export { useDateFormatter } from './hooks/useDateFormatter'
export { useDualDates, useSchoolDate, useSchoolSettings, useSchoolToday } from './hooks/useSchoolToday'

// The school's day and calendar
export {
  addIsoDays,
  bsOf,
  formatSchoolDate,
  formatSchoolDateRange,
  formatSchoolTime,
  isIsoDay,
  isoDateInTimeZone,
  localDigits,
  schoolDateParts,
  schoolDateRangeParts,
  schoolDayOf,
  schoolPartOfDay,
  schoolToday,
} from './school-date'
export type { PartOfDay, SchoolDateOptions, SchoolDateParts, SchoolDateStyle } from './school-date'

// A short academic-year name for captions and pickers
export { academicYearLabel, isAcademicYearSlug } from './academic-year-label'
export type { AcademicYearForLabel } from './academic-year-label'

// Calendar core (#717 CAL-0): the one month and weekday name table, the BS
// month grid, the school week and the timetable day
export {
  BS_MONTH_NAMES_EN,
  BS_MONTH_NAMES_NE,
  DAY_NAMES_EN,
  DAY_NAMES_NE,
  adMonthShort,
  adMonthName,
  bsMonthName,
  weekdayName,
  bsMonthMatrix,
  schoolMonths,
  bsRange,
  rangeKey,
  weekDays,
  layoutAllDay,
  schoolWeek,
  periodDay,
  periodClock,
  periodClockLabel,
  minutesOf,
  nowPeriod,
} from './calendar'
export type {
  NameForm,
  CalendarCell,
  SchoolMonths,
  SchoolCalendarSystem,
  IsoRange,
  AllDayItem,
  AllDaySegment,
  AllDayWeek,
  SchoolWeekDay,
  PeriodDayOptions,
  PeriodRow,
  PeriodRowBase,
  ClassPeriodRow,
  BreakRow,
  TimetableMeeting,
  TimetablePeriod,
  TimetableSection,
  NowPeriod,
} from './calendar'
export { billingPeriodName, type BilledPeriod } from './billing-period'
