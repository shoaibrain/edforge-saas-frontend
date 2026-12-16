import { useMemo } from 'react'
import type { ResultCardResponseDto, StudentProfileResponseDto } from '@aibrains/shared-types'
import { usePermission } from '@edforge/abac'
import { atRiskWindow } from '@edforge/config/attendance'
import { addIsoDays, useSchoolToday } from '@edforge/date-utils'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../hooks'
import { useStudentAttendance } from '../../../hooks/useAttendance'
import { useStudentTrends } from '../../school/gradebook/useStudentRates'
import { ATTENDANCE_TREND_DAYS } from '../../../lib/school/students'
import { homeClassroom, longestAbsentRun, todayMark } from '../../../lib/school/studentRecord'
import { useActiveSchoolId } from '../../../stores/app.store'
import type { StudentAttendanceTrend } from '../../../services/academics.service'
import { usePublishedCards } from './phone/results'

type Classroom = NonNullable<StudentProfileResponseDto['classrooms']>[number]

export interface RecordGlanceWindow {
  from: string
  to: string
  isTerm: boolean
}

export interface RecordGlance {
  canViewAttendance: boolean
  /** Today's mark; null when not marked, undefined while unknown. */
  mark: string | null | undefined
  /** The student's marked days in the window; undefined while unknown or unread. */
  marks: ReadonlyArray<{ date: string; status: string; sectionId?: string }> | undefined
  /** The longest run of days marked absent; undefined while unknown. */
  absentRun: number | undefined
  /** The attendance the Students list shows, only once a day is marked. */
  trend: StudentAttendanceTrend | null
  trendLoading: boolean
  /** The at-risk / this-term window used for attendance reads. */
  window: RecordGlanceWindow | null
  /** The latest published report card; null when none, undefined while unknown or unread. */
  report: ResultCardResponseDto | null | undefined
  home: Classroom | null
}

/**
 * Today, then the term, for one student (S8-10): today's mark and a run of
 * absences from the student's marked days, the rate from student-trends
 * (using the shared atRiskWindow), and the year's published cards.
 */
export function useRecordGlance(student: StudentProfileResponseDto): RecordGlance {
  const schoolId = useActiveSchoolId() || ''
  const today = useSchoolToday()
  const canViewAttendance = !!usePermission('view', 'attendance', schoolId)
  const year = useCurrentAcademicYear(schoolId, !!schoolId)
  const yearId = student.currentEnrollment?.academicYearId || year.data?.yearId || ''
  const periods = useGradingPeriods(schoolId, yearId, !!schoolId && !!yearId)

  const termSpan = useMemo(
    () => (yearId && periods.isPending ? null : atRiskWindow(today, periods.data, year.data?.startDate)),
    [yearId, periods.isPending, periods.data, year.data?.startDate, today],
  )
  const querySpan = useMemo<RecordGlanceWindow | null>(() => {
    if (termSpan) return { ...termSpan, isTerm: true }
    if (yearId && periods.isPending) return null
    return { from: addIsoDays(today, -ATTENDANCE_TREND_DAYS), to: today, isTerm: false }
  }, [termSpan, yearId, periods.isPending, today])

  const records = useStudentAttendance({
    studentId: student.studentId,
    schoolId,
    startDate: querySpan?.from ?? '',
    endDate: querySpan?.to ?? '',
    enabled: canViewAttendance && !!querySpan,
  })
  const marks = Array.isArray(records.data) ? records.data : undefined
  const ids = useMemo(() => [student.studentId], [student.studentId])
  const { trends, isLoading: trendLoading } = useStudentTrends(
    schoolId,
    ids,
    querySpan?.from ?? '',
    querySpan?.to ?? '',
    !!querySpan,
  )
  const trend = trends.get(student.studentId)
  const enrollmentId = student.currentEnrollment?.enrollmentId
  const results = usePublishedCards(enrollmentId)
  const ready = !!enrollmentId && !results.isLoading && !results.isError
  const hasTrend = !!trend && trend.totalDays > 0 && trend.rate != null && (trend as { markedRate?: number | null }).markedRate !== null

  return {
    canViewAttendance,
    marks,
    mark: marks ? todayMark(marks, today) : undefined,
    absentRun: marks ? longestAbsentRun(marks) : undefined,
    trend: hasTrend ? trend : null,
    trendLoading: trendLoading || (!!yearId && periods.isPending),
    window: querySpan,
    report: ready ? (results.cards.at(-1) ?? null) : undefined,
    home: homeClassroom(student.classrooms),
  }
}
