/**
 * The old Classrooms › Attendance tab (/classrooms?tab=attendance), now a
 * legacy entry (S10-01): the school's attendance board is folded into the
 * Academics overview, so the plain link lands there. Its monthly report
 * (?tab=attendance&mode=report) stays a page of its own, opened from the
 * overview's Attendance column, and its back link returns to the overview.
 */
import { useMemo } from 'react'
import { Navigate, useNavigate, useSearch } from '@tanstack/react-router'
import { useIsPhone } from '@edforge/ui'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { schoolToday } from '@edforge/date-utils'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicYears } from '../../../hooks/useSchool'
import { NoCurrentAcademicYearEmptyState } from '../../common'
import { MonthlyReport } from './MonthlyReport'
import { PhoneMonthlyReport } from './PhoneMonthlyReport'
import type { YearInfo } from '../classrooms/useClassroomsData'

interface AttendanceSearch {
  year?: string
  mode?: 'report'
}

export function AttendanceTab() {
  const search = useSearch({ strict: false }) as AttendanceSearch
  if (search.mode !== 'report') return <Navigate to="/" replace />
  return <AttendanceReport />
}

function AttendanceReport() {
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const search = useSearch({ strict: false }) as AttendanceSearch
  const schoolId = useActiveSchoolId() || ''
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const calendarSystem = regional?.calendarSystem ?? 'gregorian'
  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo<YearInfo[]>(
    () =>
      (yearsQuery.data ?? [])
        .map((y) => ({ yearId: y.yearId, name: y.name, isCurrent: !!y.isCurrent, startDate: y.startDate, endDate: y.endDate }))
        .sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? '')),
    [yearsQuery.data],
  )
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0] ?? null
  const back = () => void navigate({ to: '/', search: {} as never })

  if (yearsQuery.isLoading) return null
  if (!year) return <div className="p-6"><NoCurrentAcademicYearEmptyState /></div>
  if (isPhone) return <PhoneMonthlyReport schoolId={schoolId} year={year} today={today} calendarSystem={calendarSystem} onBack={back} />
  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))] p-4 lg:p-6">
      <MonthlyReport
        schoolId={schoolId}
        years={years}
        year={year}
        today={today}
        calendarSystem={calendarSystem}
        onYear={(id) => void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, year: id, month: undefined })) as never, replace: true })}
        onBack={back}
      />
    </div>
  )
}
