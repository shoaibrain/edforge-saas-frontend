import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSchoolAbsences, useSchoolDay, useStudentLeaveToday } from '@edforge/api-client/hooks'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { absencesByStudent, attendanceTaken } from '../../../lib/school/absent-today'
import { checkInInstant } from '../../../lib/take-attendance'

/**
 * Today's absences and late arrivals for the admin's and the principal's Students list, read while
 * the list or a student's quick look shows them. The school's day (which classes
 * haven't taken attendance) is read only for the list.
 */
export function useAbsentToday(schoolId: string, academicYearId: string | null, { canRead, shown }: { canRead: boolean; shown: boolean }) {
  const { i18n } = useTranslation('academics')
  const zone = getSchoolContext().resolvedSettings?.timezone
  const today = schoolToday(zone)
  const read = useSchoolAbsences(schoolId, today, { canRead })
  const day = useSchoolDay(schoolId, academicYearId, today, { canRead: canRead && shown })
  const leave = useStudentLeaveToday(schoolId, today, { canRead })
  const byStudent = useMemo(() => {
    if (!read.data || leave.loading) return null
    // The day it was asked or approved, on the school's clock.
    const by = new Map([...leave.by].map(([id, l]) => [id, { ...l, at: l.at && schoolToday(zone, new Date(l.at)) }]))
    const all = absencesByStudent(read.data.items, { certain: leave.certain, by })
    for (const [id, a] of all) {
      if (!a.late?.at) continue
      const at = checkInInstant(today, a.late.at, zone)
      all.set(id, { ...a, late: { at: at && formatSchoolTime(at, { language: i18n.language, timeZone: zone }) } })
    }
    return all
  }, [read.data, leave, zone, today, i18n.language])
  const completion = day.data?.sectionCompletion
  const taken = useMemo(() => (completion && !completion.unavailable ? attendanceTaken(completion.sections) : null), [completion])
  return { byStudent, taken, readAt: read.data?.readAt, loading: read.state === 'loading' || leave.loading, failed: read.state === 'failed' || read.state === 'missing', retry: read.refetch }
}
