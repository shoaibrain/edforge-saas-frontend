import { useQuery } from '@tanstack/react-query'
import { getStudentClassAttendance } from '../services/academics.service'
import { attendanceKeys } from './useAttendance'

/** The same span as the student's class periods marked it, for the late marks. */
export function useStudentClassAttendance({ studentId, schoolId, startDate, endDate, enabled }: { studentId: string; schoolId: string; startDate?: string; endDate: string; enabled: boolean }) {
  return useQuery({
    queryKey: [...attendanceKeys.studentHistory(studentId, { startDate, endDate }), schoolId, 'classes'],
    queryFn: () => getStudentClassAttendance(studentId, { schoolId, startDate: startDate!, endDate }),
    enabled: enabled && !!studentId && !!schoolId && !!startDate,
    staleTime: 2 * 60 * 1000,
  })
}
