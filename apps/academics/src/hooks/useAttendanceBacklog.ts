import { useQuery } from '@tanstack/react-query'
import { getAttendanceBacklog } from '../services/academics.service'
import { backlogOf } from '../lib/overview/attendance-backlog'

export const attendanceBacklogKey = (schoolId: string) => ['academics', 'overview', 'attendance-backlog', schoolId] as const

export function useAttendanceBacklog(schoolId: string, enabled: boolean) {
  const read = useQuery({
    queryKey: attendanceBacklogKey(schoolId),
    queryFn: ({ signal }) => getAttendanceBacklog(schoolId, signal),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  })
  return backlogOf(read.data, read.error)
}
