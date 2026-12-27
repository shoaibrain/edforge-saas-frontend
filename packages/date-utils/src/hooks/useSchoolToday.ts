import { useCallback, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { getSchoolContext, onSchoolChange } from '@edforge/config/school-context-channel'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import {
  formatSchoolDate,
  formatSchoolDateRange,
  schoolDateParts,
  schoolDateRangeParts,
  schoolToday,
  type SchoolDateOptions,
  type SchoolDateStyle,
} from '../school-date'

type DateValue = string | Date | null | undefined

function readSettings(): ResolvedSettings | undefined {
  return getSchoolContext().resolvedSettings
}

/** The workspace settings the shell broadcasts, re-read on every school or settings change. */
export function useSchoolSettings(): ResolvedSettings | undefined {
  return useSyncExternalStore(onSchoolChange, readSettings, readSettings)
}

/** Whether the school shows the Gregorian date beside a Bikram Sambat one (`enableDualDateDisplay`). True before settings arrive. */
export function useDualDates(): boolean {
  return useSchoolSettings()?.enableDualDateDisplay ?? true
}

/** The school's date (YYYY-MM-DD) in the workspace time zone. */
export function useSchoolToday(): string {
  return schoolToday(useSchoolSettings()?.timezone)
}

/** The school's today and formatters bound to the workspace calendar and the UI language. */
export function useSchoolDate() {
  const settings = useSchoolSettings()
  const { i18n } = useTranslation()
  const language = i18n?.language
  const calendar = settings?.calendarSystem ?? 'gregorian'
  const timeZone = settings?.timezone
  const dateFormat = settings?.dateFormat

  const bind = useCallback(
    (options?: SchoolDateOptions): SchoolDateOptions => ({ calendar, timeZone, dateFormat, language, ...options }),
    [calendar, timeZone, dateFormat, language],
  )

  return {
    today: schoolToday(timeZone),
    calendar,
    format: useCallback((value: DateValue, style?: SchoolDateStyle, options?: SchoolDateOptions) => formatSchoolDate(value, style, bind(options)), [bind]),
    formatRange: useCallback(
      (from: DateValue, to: DateValue, style?: SchoolDateStyle, options?: SchoolDateOptions) => formatSchoolDateRange(from, to, style, bind(options)),
      [bind],
    ),
    parts: useCallback((value: DateValue, style?: SchoolDateStyle, options?: SchoolDateOptions) => schoolDateParts(value, style, bind(options)), [bind]),
    rangeParts: useCallback(
      (from: DateValue, to: DateValue, style?: SchoolDateStyle, options?: SchoolDateOptions) => schoolDateRangeParts(from, to, style, bind(options)),
      [bind],
    ),
  }
}
