/** The term today falls in: the line a refused page writes under its title. Null when it can't be read. */
import { schoolToday } from '@edforge/date-utils'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { useCurrentAcademicYear, useGradingPeriods } from './useSchool'
import { useActiveSchoolId } from '../stores/app.store'
import { pickTerm, periodId, type ProgressPeriod } from '../lib/progress'

export function useTermLine(): string | null {
  const schoolId = useActiveSchoolId() || ''
  const year = useCurrentAcademicYear(schoolId)
  const yearId = year.data?.yearId ?? ''
  const terms = useGradingPeriods(schoolId, yearId, !!yearId)
  // The term is an extra line on a refusal: unread, the line is left out rather than guessed.
  if (year.isError || terms.isError) return null
  const periods = (terms.data ?? []) as unknown as ProgressPeriod[]
  const termId = periods.length ? pickTerm(periods, schoolToday(getSchoolContext().resolvedSettings?.timezone)) : null
  return periods.find((p) => periodId(p) === termId)?.name ?? null
}
