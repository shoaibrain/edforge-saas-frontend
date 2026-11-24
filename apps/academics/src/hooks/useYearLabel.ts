import { useCallback } from 'react'
import { academicYearLabel, localDigits, type AcademicYearForLabel } from '@edforge/date-utils'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { useTranslation } from '@edforge/i18n'

/**
 * Academic years as captions and pickers show them: "2083", not the generated
 * "2083-academic-year", in the UI language's digits. API calls keep the year's
 * real name.
 */
export function useYearLabel(): (year: AcademicYearForLabel | null | undefined) => string {
  const calendar = getSchoolContext().resolvedSettings?.calendarSystem
  const language = useTranslation().i18n?.language
  return useCallback(
    (year: AcademicYearForLabel | null | undefined) => localDigits(academicYearLabel(year, calendar), language),
    [calendar, language],
  )
}

/** The same year for download file names: always ASCII digits, so a name survives every file system and mail client. */
export function useYearFileLabel(): (year: AcademicYearForLabel | null | undefined) => string {
  const calendar = getSchoolContext().resolvedSettings?.calendarSystem
  return useCallback((year: AcademicYearForLabel | null | undefined) => academicYearLabel(year, calendar), [calendar])
}
