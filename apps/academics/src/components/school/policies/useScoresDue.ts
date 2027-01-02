/** When this term's scores are due: the current grading period's `gradesDueDate`. */
import { schoolToday } from '@edforge/date-utils'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { useGradingPeriods } from '../../../hooks/useSchool'
import { periodId, pickTerm } from '../../../lib/progress'

export function useScoresDue(schoolId: string, yearId: string, enabled = true) {
  const periods = useGradingPeriods(schoolId, yearId, enabled)
  const termId = pickTerm(periods.data ?? [], schoolToday(getSchoolContext().resolvedSettings?.timezone))
  const term = periods.data?.find((p) => periodId(p) === termId)
  const date = term?.gradesDueDate?.slice(0, 10)
  return { date, lastDay: !!date && date === term?.endDate.slice(0, 10), isLoading: periods.isLoading, isError: periods.isError, refetch: periods.refetch }
}
