import { useMemo } from 'react'
import { useSchoolAbsences, useSchoolDay } from '@edforge/api-client/hooks'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { schoolToday } from '@edforge/date-utils'
import { absencesByStudent, attendanceTaken } from '../../../lib/school/absent-today'

/**
 * Today's absences for the admin's and the principal's Students list, read while
 * the list or a student's quick look shows them. The school's day (which classes
 * haven't taken attendance) is read only for the list.
 */
export function useAbsentToday(schoolId: string, academicYearId: string | null, { canRead, shown }: { canRead: boolean; shown: boolean }) {
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const read = useSchoolAbsences(schoolId, today, { canRead })
  const day = useSchoolDay(schoolId, academicYearId, today, { canRead: canRead && shown })
  const byStudent = useMemo(() => (read.data ? absencesByStudent(read.data.items) : null), [read.data])
  const completion = day.data?.sectionCompletion
  const taken = useMemo(() => (completion && !completion.unavailable ? attendanceTaken(completion.sections) : null), [completion])
  return { byStudent, taken, readAt: read.data?.readAt, loading: read.state === 'loading', failed: read.state === 'failed' || read.state === 'missing', retry: read.refetch }
}
