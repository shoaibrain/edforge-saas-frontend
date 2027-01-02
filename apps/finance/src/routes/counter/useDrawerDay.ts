/** Today's takings, counted by the server: the summary asked for today alone. */
import { useDashboardSummary } from '@edforge/finance-services'
import { drawerDay } from './model'

export function useDrawerDay(schoolId: string, today: string, options: { enabled?: boolean } = {}) {
  const query = useDashboardSummary(schoolId, { from: today, to: today }, options)
  // A figure left over from before a failed read is not today's: it is not shown.
  const day = query.isError ? null : drawerDay(query.data, today)
  return {
    day,
    /** Still being read for the first time; anything else without `day` could not be read. */
    loading: query.isLoading,
    retry: () => void query.refetch(),
  }
}
