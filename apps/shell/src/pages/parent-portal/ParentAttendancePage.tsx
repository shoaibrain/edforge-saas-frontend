/**
 * Parent Portal — Child's Attendance Page (v2)
 *
 * Scoped to activeChild and styled exclusively for Family Portal prototypes.
 */

import { PortalLoadFailed } from '../portal-shared/PortalLoadFailed'
import { useState, useMemo } from 'react'
import { WidgetErrorBoundaryV2, AttendanceMonthHeat } from '@edforge/ui'
import { AlertCircle } from 'lucide-react'
import { useAppStore } from '../../stores/app.store'
import { useSettings, useShell } from '../../lib/shell-context'
import { useParentPortal } from './ParentPortalLayout'
import { usePortalAttendanceSummary, usePortalStudentAttendance } from '../../hooks/usePortalStudentAttendance'
import { usePortalCalendarDates } from '../../hooks/usePortalCalendarDates'
import { usePortalCurrentAcademicYear } from '../../hooks/usePortalCurrentAcademicYear'
import { NoActiveChild } from '../portal-shared/NoActiveChild'
import { PortalAttendanceHero } from '../portal-shared/PortalAttendanceHero'
import { AttendanceRecordsList } from '../portal-shared/AttendanceRecordsList'
import { AttendancePatterns } from './sections/AttendancePatterns'
import { buildHeatmapDays } from '../portal-shared/heatmap'
import { weekendDays } from '../portal-shared/insights'
import { adToBS, bsMonthName, formatSchoolDate, useSchoolToday } from '@edforge/date-utils'

// ============================================================================
// COMPONENT
// ============================================================================

export default function ParentAttendancePage() {
  const { activeChild } = useParentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { activeSchoolYear } = useShell()

  if (!activeChild) return <NoActiveChild />

  const studentId = activeChild.studentId
  const schoolId = activeSchoolId ?? activeChild.schoolId

  return (
    <ParentAttendanceContent
      studentId={studentId}
      schoolId={schoolId}
      childName={activeChild.firstName}
      academicYearId={activeSchoolYear?.id}
    />
  )
}

function ParentAttendanceContent({
  studentId,
  schoolId,
  childName,
  academicYearId,
}: {
  studentId: string
  schoolId: string
  childName: string
  academicYearId?: string
}) {
  const settings = useSettings()
  const today = useSchoolToday()
  const { data: yearData } = usePortalCurrentAcademicYear(schoolId)
  const yearId = academicYearId ?? yearData?.id ?? ''

  const [heatmapMonth, setHeatmapMonth] = useState(() => today.slice(0, 7))

  const { startDate, endDate, monthLabel } = useMemo(() => {
    const [y, m] = heatmapMonth.split('-').map(Number)
    const start = new Date(Date.UTC(y, m - 1, 1))
    const endDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const first = `${heatmapMonth}-01`
    const last = `${heatmapMonth}-${String(endDay).padStart(2, '0')}`
    const adLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(start)
    const bsA = adToBS(first)
    const bsB = adToBS(last)
    const bsLabel =
      settings?.calendarSystem === 'bikram_sambat' && bsA && bsB
        ? bsA.month === bsB.month
          ? `${bsMonthName(bsA.month)} ${bsA.year}`
          : `${bsMonthName(bsA.month)} – ${bsMonthName(bsB.month)} ${bsB.year}`
        : null
    return { startDate: first, endDate: last, monthLabel: bsLabel ? `${adLabel} · ${bsLabel}` : adLabel }
  }, [heatmapMonth, settings?.calendarSystem])

  const { data: summary, isLoading: summaryLoading, isError: summaryError, refetch: refetchSummary } =
    usePortalAttendanceSummary(studentId, schoolId, { academicYearId: yearId })
  const { data: records, isLoading: recordsLoading, isError: recordsError, refetch: refetchRecords } =
    usePortalStudentAttendance(studentId, schoolId, startDate, endDate)
  const { data: calendarData } =
    usePortalCalendarDates(schoolId, yearId, { from: startDate, to: endDate })

  const heatmapDays = useMemo(() => {
    return buildHeatmapDays(heatmapMonth, records, calendarData?.items, {
      today,
      timeZone: settings?.timezone,
      calendarSystem: settings?.calendarSystem,
    })
  }, [heatmapMonth, records, calendarData, today, settings?.timezone, settings?.calendarSystem])

  // Look for any absences missing notes to trigger the unexplained action banner
  const unexplainedRecord = useMemo(() => {
    if (!records) return null
    return records.find((r) => r.status === 'absent' && !r.notes)
  }, [records])

  if ((recordsError && !records) || (summaryError && !summary)) {
    return (
      <div className="fp-content">
        <div className="mb-10">
          <h1 className="fp-page-title">
            {childName}'s <em>attendance.</em>
          </h1>
        </div>
        <PortalLoadFailed onRetry={() => { void refetchRecords(); void refetchSummary() }} />
      </div>
    )
  }

  return (
    <div className="fp-content">
      {/* Editorial Page Head */}
      <div className="mb-10">
        <h1 className="fp-page-title">
          {childName}'s <em>attendance.</em>
        </h1>
      </div>
      
      {/* Action Banner (Dynamic parsing of unexplained absences) */}
      {unexplainedRecord && (
        <div className="fp-action-banner">
          <div className="fp-icon"><AlertCircle strokeWidth={2} /></div>
          <div style={{ flex: 1 }}>
            <h3>{formatSchoolDate(unexplainedRecord.date, 'weekday')}'s absence is <em>unexplained.</em></h3>
            <p>The front office marked {childName} absent on {formatSchoolDate(unexplainedRecord.date, 'monthDay')} but no reason is on file. A quick note closes the loop and keeps the record clean.</p>
          </div>
          <div>
            <button className="fp-t-btn primary"
              // allow-presentation-style: the family portal's own palette
              style={{ background: 'var(--fp-ink)', color: 'var(--fp-paper)', padding: '12px 24px', fontSize: '13px' }} disabled>
              Add a reason
            </button>
          </div>
        </div>
      )}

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
          <AttendancePatterns
            summary={summary}
            records={records}
            calendarDates={calendarData?.items}
            childName={childName}
          />
        </WidgetErrorBoundaryV2>
      </div>
    </div>
  )
}
