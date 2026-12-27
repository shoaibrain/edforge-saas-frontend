/** Calendar core (#717 CAL-0): pure BS month, school week and period-day maths. */
export { bsMonthMatrix, type CalendarCell } from './month-matrix'
export { schoolMonths, type SchoolMonths, type SchoolCalendarSystem } from './school-months'
export { schoolWeek, type SchoolWeekDay } from './school-week'
export { bsRange, rangeKey, type IsoRange } from './range'
export { weekDays } from './week'
export { layoutAllDay, type AllDayItem, type AllDaySegment, type AllDayWeek } from './all-day-layout'
export {
  periodDay,
  periodClock,
  periodClockLabel,
  nepaliClock,
  nepaliDayPart,
  minutesOf,
  type PeriodDayOptions,
  type PeriodRow,
  type PeriodRowBase,
  type ClassPeriodRow,
  type BreakRow,
  type TimetableMeeting,
  type TimetablePeriod,
  type TimetableSection,
} from './period-day'
export { nowPeriod, type NowPeriod } from './now-period'
export {
  BS_MONTH_NAMES_EN,
  BS_MONTH_NAMES_NE,
  DAY_NAMES_EN,
  DAY_NAMES_NE,
  adMonthShort,
  adMonthName,
  bsMonthName,
  weekdayName,
  type NameForm,
} from './names'
