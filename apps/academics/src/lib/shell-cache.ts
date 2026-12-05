/**
 * Today's reads the shell already made, for the same endpoints Academics
 * reads under its own keys (#756 §11, request budget). Academics seeds its
 * queries from them, so its first frame after Today shows the figures Today
 * showed, without waiting on a second request for the same answer. The
 * query still refetches once the seed is stale. The keys mirror
 * `apps/shell/src/hooks/useHomeData.ts` (`homeKeys`) and
 * `apps/shell/src/hooks/useClassPeriods.ts` (`classPeriodKeys`).
 */
import type { QueryClient, QueryKey } from '@tanstack/react-query'

export const shellKeys = {
  /** GET /academics/attendance/overview */
  attendanceOverview: (schoolId: string, yearId: string, date: string) => ['home', 'attendance-overview', schoolId, yearId, date] as const,
  /** GET /academics/dashboard/overview */
  dashboardOverview: (schoolId: string, yearId: string, date: string) => ['home', 'overview', schoolId, yearId, date] as const,
  /** GET /schools/:schoolId/class-periods */
  classPeriods: (schoolId: string) => ['class-periods', 'list', schoolId] as const,
}

/** `initialData` and its age from another key's cached answer; nothing when it holds none. */
export function seedFrom<T>(client: QueryClient, key: QueryKey) {
  return {
    initialData: () => client.getQueryData<T>(key),
    initialDataUpdatedAt: () => client.getQueryState(key)?.dataUpdatedAt,
  }
}
