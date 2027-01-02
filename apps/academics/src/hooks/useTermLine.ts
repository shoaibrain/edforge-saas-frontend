/** The term today falls in: the line a refused page writes under its title. Null when it can't be read. */
import { schoolToday } from '@edforge/date-utils'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { useCurrentAcademicYear, useGradingPeriods } from './useSchool'
import { useActiveSchoolId } from '../stores/app.store'
import { pickTerm, periodId, type ProgressPeriod } from '../lib/progress'

export function useTermLine(): string | null {
  const schoolId = useActiveSchoolId() || ''
  const yearId = useCurrentAcademicYear(schoolId).data?.yearId ?? ''
  const periods = (useGradingPeriods(schoolId, yearId, !!yearId).data ?? []) as unknown as ProgressPeriod[]
  const termId = periods.length ? pickTerm(periods, schoolToday(getSchoolContext().resolvedSettings?.timezone)) : null
  return periods.find((p) => periodId(p) === termId)?.name ?? null
}
