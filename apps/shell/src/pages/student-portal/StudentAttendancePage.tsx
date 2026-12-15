/**
 * Student Portal — My Attendance Page (v2)
 *
 * Rewritten completely to synchronize layout, grid structure, and aesthetics
 * with the updated `data-family-portal` components used in the Parent view.
 */

import { useState, useMemo } from 'react'
import { WidgetErrorBoundaryV2, AttendanceMonthHeat } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { useSettings, useShell } from '../../lib/shell-context'
import { useStudentPortal } from './StudentPortalLayout'
import { usePortalAttendanceSummary, usePortalStudentAttendance } from '../../hooks/usePortalStudentAttendance'
import { usePortalCalendarDates } from '../../hooks/usePortalCalendarDates'
import { usePortalCurrentAcademicYear } from '../../hooks/usePortalCurrentAcademicYear'

import { PortalAttendanceHero } from '../portal-shared/PortalAttendanceHero'
import { AttendanceRecordsList } from '../portal-shared/AttendanceRecordsList'
import { AttendancePatterns } from '../parent-portal/sections/AttendancePatterns'
import { buildHeatmapDays } from '../portal-shared/heatmap'
import { weekendDays } from '../portal-shared/insights'
import { useSchoolToday } from '@edforge/date-utils'

// ============================================================================
// COMPONENT
// ============================================================================

export default function StudentAttendancePage() {
  const { studentId, studentProfile } = useStudentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { activeSchoolYear } = useShell()
  const schoolId = activeSchoolId ?? studentProfile.schoolId

  return (
    <StudentAttendanceContent
      studentId={studentId}
      schoolId={schoolId}
      academicYearId={activeSchoolYear?.id}
      studentName={studentProfile.firstName}
    />
  )
}

function StudentAttendanceContent({
  studentId,
  schoolId,
  academicYearId,
  studentName: _studentName
}: {
  studentId: string
  schoolId: string
  academicYearId?: string
  studentName: string
}) {
  const settings = useSettings()
  const today = useSchoolToday()
  const { data: yearData } = usePortalCurrentAcademicYear(schoolId)
  const yearId = academicYearId ?? yearData?.id ?? ''

  // Month state for heatmap
  const [heatmapMonth, setHeatmapMonth] = useState(() => today.slice(0, 7))

  // Date range for the heatmap month
  const { startDate, endDate, monthLabel } = useMemo(() => {
    const [y, m] = heatmapMonth.split('-').map(Number)
    const start = new Date(Date.UTC(y, m - 1, 1))
    const endDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
    return {
      startDate: `${heatmapMonth}-01`,
      endDate: `${heatmapMonth}-${String(endDay).padStart(2, '0')}`,
      monthLabel: new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(start),
    }
  }, [heatmapMonth])

  // Data hooks
  const { data: summary, isLoading: summaryLoading } =
    usePortalAttendanceSummary(studentId, schoolId, { academicYearId: yearId })
  const { data: records, isLoading: recordsLoading } =
    usePortalStudentAttendance(studentId, schoolId, startDate, endDate)
  const { data: calendarData } =
    usePortalCalendarDates(schoolId, yearId, { from: startDate, to: endDate })

  // Build heatmap days
  const heatmapDays = useMemo(() => {
    return buildHeatmapDays(heatmapMonth, records, calendarData?.items, {
      today,
      timeZone: settings?.timezone,
      calendarSystem: settings?.calendarSystem,
    })
  }, [heatmapMonth, records, calendarData, today, settings?.timezone, settings?.calendarSystem])

  return (
    <div className="fp-content">
      {/* Editorial Page Head */}
      <h1 className="fp-page-title mb-10">
        My <em>attendance.</em>
      </h1>

      {/* Hero Metrics */}
      <WidgetErrorBoundaryV2>
        <PortalAttendanceHero
          summary={summary}
          loading={summaryLoading}
        />
      </WidgetErrorBoundaryV2>

      {/* Monthly Calendar View */}
      <WidgetErrorBoundaryV2>
        <AttendanceMonthHeat
          className="fp-cal-container"
          yearMonth={heatmapMonth}
          days={heatmapDays}
          onMonthChange={setHeatmapMonth}
          monthLabel={monthLabel}
          daysOff={weekendDays(settings?.calendarSystem)}
        />
      </WidgetErrorBoundaryV2>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        <WidgetErrorBoundaryV2>
          <AttendanceRecordsList
             records={records}
             loading={recordsLoading}
          />
        </WidgetErrorBoundaryV2>

        <WidgetErrorBoundaryV2>
          {/* Note: In Student context, we still render Patterns instead of abstract sparkline
              for exact feature parity with the Parent UX as requested mapping. */}
          <AttendancePatterns
             summary={summary}
             records={records}
             calendarDates={calendarData?.items}
             childName="My"
          />
        </WidgetErrorBoundaryV2>
      </div>

    </div>
  )
}
