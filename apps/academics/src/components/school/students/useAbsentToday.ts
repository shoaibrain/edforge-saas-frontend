import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSchoolAbsences, useSchoolDay, useSchoolOutAndLate, useStudentLeaveToday } from '@edforge/api-client/hooks'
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
  // Late arrivals are nobody to call, so they are read without any guardian contact. If this fails,
  // the calls still show and the late group is left off. Only the list has that group, so nothing else
  // reads them: the list's request budget only goes down.
  const arrivals = useSchoolOutAndLate(schoolId, today, { canRead: canRead && shown })
  const day = useSchoolDay(schoolId, academicYearId, today, { canRead: canRead && shown })
  const leave = useStudentLeaveToday(schoolId, today, { canRead })
  const byStudent = useMemo(() => {
    if (!read.data || leave.loading || arrivals.state === 'loading') return null
    // The day it was asked or approved, on the school's clock.
    const by = new Map([...leave.by].map(([id, l]) => [id, { ...l, at: l.at && schoolToday(zone, new Date(l.at)) }]))
    const late = (arrivals.data ?? []).filter((r) => r.status === 'late' || r.status === 'tardy')
    const all = absencesByStudent([...read.data.items, ...late], { certain: leave.certain, by })
    for (const [id, a] of all) {
      if (!a.late?.at) continue
      const at = checkInInstant(today, a.late.at, zone)
      all.set(id, { ...a, late: { at: at && formatSchoolTime(at, { language: i18n.language, timeZone: zone }) } })
    }
    return all
  }, [read.data, arrivals.data, arrivals.state, leave, zone, today, i18n.language])
  const completion = day.data?.sectionCompletion
  const taken = useMemo(() => (completion && !completion.unavailable ? attendanceTaken(completion.sections) : null), [completion])
  // The listed records are the daily register, where a late mark on a class sheet counts as
  // present: the day's overview says how many came late, so the rest are never "nobody".
  const lateOnSheets = byStudent && completion && !completion.unavailable ? Math.max(0, (day.data?.todaySummary?.late ?? 0) - [...byStudent.values()].filter((a) => a.late).length) : 0
  return { byStudent, taken, lateOnSheets, readAt: read.data?.readAt, loading: read.state === 'loading' || (!!academicYearId && day.state === 'loading') || arrivals.state === 'loading' || leave.loading, failed: read.state === 'failed' || read.state === 'missing', retry: () => { void read.refetch(); void arrivals.refetch() } }
}
