/** The term today falls in, for "· Winter term" after the date. The year planner's read, so the cache is shared. */
import { useQuery } from '@tanstack/react-query'
import { tenantService } from '@/services/tenant.service'
import { useHomeAcademicYear } from '../../../hooks/useHomeData'

export function useTermName(schoolId: string, today: string, { canRead = true }: { canRead?: boolean } = {}): string | undefined {
  const yearId = useHomeAcademicYear(schoolId).data?.yearId
  const terms = useQuery({ queryKey: ['grading-periods', schoolId, yearId], queryFn: () => tenantService.getGradingPeriods(schoolId, yearId!), enabled: canRead && !!yearId, staleTime: 5 * 60_000 })
  return terms.data?.find((t) => t.startDate <= today && today <= t.endDate)?.name
}
