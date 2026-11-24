import { useCallback } from 'react'
import { academicYearLabel, localDigits, type AcademicYearForLabel } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import type { YearOption } from '@edforge/ui'
import { useFinanceSettings } from '../layouts/FinanceLayout'

/**
 * Academic years as captions and the year picker show them: "2083", not the
 * generated "2083-academic-year", in the UI language's digits. The year's
 * real name still goes to the server and into invoice data.
 */
export function useYearLabel() {
  const calendar = useFinanceSettings().calendarSystem
  const language = useTranslation().i18n?.language
  const label = useCallback(
    (year: AcademicYearForLabel | null | undefined) => localDigits(academicYearLabel(year, calendar), language),
    [calendar, language],
  )
  const options = useCallback(
    (years: readonly (AcademicYearForLabel & { yearId: string; isCurrent?: boolean })[]): YearOption[] =>
      years.map((y) => ({ yearId: y.yearId, name: label(y), isCurrent: y.isCurrent })),
    [label],
  )
  return { label, options }
}
