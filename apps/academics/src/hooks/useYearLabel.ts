import { useCallback } from 'react'
import { academicYearLabel, type AcademicYearForLabel } from '@edforge/date-utils'
import { getSchoolContext } from '@edforge/config/school-context-channel'

/**
 * Academic years as captions and pickers show them: "2083", not the generated
 * "2083-academic-year". API calls keep the year's real name.
 */
export function useYearLabel(): (year: AcademicYearForLabel | null | undefined) => string {
  const calendar = getSchoolContext().resolvedSettings?.calendarSystem
  return useCallback((year: AcademicYearForLabel | null | undefined) => academicYearLabel(year, calendar), [calendar])
}
