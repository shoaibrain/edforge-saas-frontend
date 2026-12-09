import { useMemo } from 'react'
import type { ResultCardResponseDto, StudentProfileResponseDto } from '@aibrains/shared-types'
import { usePermission } from '@edforge/abac'
import { addIsoDays, useSchoolToday } from '@edforge/date-utils'
import { useStudentAttendance } from '../../../hooks/useAttendance'
import { useStudentTrends } from '../../school/gradebook/useStudentRates'
import { ATTENDANCE_TREND_DAYS } from '../../../lib/school/students'
import { homeClassroom, longestAbsentRun, todayMark } from '../../../lib/school/studentRecord'
import { useActiveSchoolId } from '../../../stores/app.store'
import type { StudentAttendanceTrend } from '../../../services/academics.service'
import { usePublishedCards } from './phone/results'

/** The days of marks the record reads: the window the trend chart draws. */
export const RECORD_MARK_DAYS = 30

type Classroom = NonNullable<StudentProfileResponseDto['classrooms']>[number]

export interface RecordGlance {
  canViewAttendance: boolean
  /** Today's mark; null when not marked, undefined while unknown. */
  mark: string | null | undefined
  /** The longest run of days marked absent; undefined while unknown. */
  absentRun: number | undefined
  /** The attendance the Students list shows, only once a day is marked. */
  trend: StudentAttendanceTrend | null
  trendLoading: boolean
  /** The latest published report card; null when none, undefined while unknown or unread. */
  report: ResultCardResponseDto | null | undefined
  home: Classroom | null
}

/**
 * Today, then the term, for one student (S8-10): today's mark and a run of
 * absences from the student's marked days, the rate from student-trends
 * (the Students list's read and window), and the year's published cards.
 */
export function useRecordGlance(student: StudentProfileResponseDto): RecordGlance {
  const schoolId = useActiveSchoolId() || ''
  const today = useSchoolToday()
  const canViewAttendance = !!usePermission('view', 'attendance', schoolId)
  const records = useStudentAttendance({
    studentId: student.studentId,
    startDate: addIsoDays(today, -RECORD_MARK_DAYS),
    endDate: today,
    enabled: canViewAttendance,
  })
  const marks = Array.isArray(records.data) ? records.data : undefined
  const ids = useMemo(() => [student.studentId], [student.studentId])
  const { trends, isLoading: trendLoading } = useStudentTrends(schoolId, ids, addIsoDays(today, -ATTENDANCE_TREND_DAYS), today)
  const trend = trends.get(student.studentId)
  const enrollmentId = student.currentEnrollment?.enrollmentId
  const results = usePublishedCards(enrollmentId)
  const ready = !!enrollmentId && !results.isLoading && !results.isError

  return {
    canViewAttendance,
    mark: marks ? todayMark(marks, today) : undefined,
    absentRun: marks ? longestAbsentRun(marks) : undefined,
    trend: trend && trend.totalDays > 0 ? trend : null,
    trendLoading,
    report: ready ? (results.cards.at(-1) ?? null) : undefined,
    home: homeClassroom(student.classrooms),
  }
}
