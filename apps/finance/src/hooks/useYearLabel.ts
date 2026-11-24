import { useCallback } from 'react'
import { academicYearLabel, type AcademicYearForLabel } from '@edforge/date-utils'
import type { YearOption } from '@edforge/ui'
import { useFinanceSettings } from '../layouts/FinanceLayout'

/**
 * Academic years as captions and the year picker show them: "2083", not the
 * generated "2083-academic-year". The year's real name still goes to the
 * server and into invoice data.
 */
export function useYearLabel() {
  const calendar = useFinanceSettings().calendarSystem
  const label = useCallback((year: AcademicYearForLabel | null | undefined) => academicYearLabel(year, calendar), [calendar])
  const options = useCallback(
    (years: readonly (AcademicYearForLabel & { yearId: string; isCurrent?: boolean })[]): YearOption[] =>
      years.map((y) => ({ yearId: y.yearId, name: label(y), isCurrent: y.isCurrent })),
    [label],
  )
  return { label, options }
}
