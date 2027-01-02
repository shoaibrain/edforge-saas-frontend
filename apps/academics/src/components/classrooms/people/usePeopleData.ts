import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { usePermission } from '@edforge/abac'
import { schoolToday } from '@edforge/date-utils'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useSectionRoster } from '../../../hooks/useSections'
import { useCourse } from '../../../hooks/useCourses'
import { useSchoolStaff, flattenStaffData, getStaffDisplayName } from '../../../hooks/useStaff'
import { useAttendancePolicy } from '../../../hooks/useAttendance'
import { useSectionAttendanceRecords } from '../../../hooks/useSectionAttendance'
import { useGradingPolicies, useSectionGrades } from '../../../hooks/useGrades'
import { getAttendanceStudentTrends, type StudentAttendanceTrend } from '../../../services/academics.service'
import {
  buildPeopleRows,
  DEFAULT_THRESHOLDS,
  summarizePeople,
  type PeopleRow,
  type PeopleSummary,
  type PeopleThresholds,
} from '../../../lib/people-insights'
import type { CountingPolicy } from '../../../lib/school/attendance'
import { isPrePrimaryCourse, passMark as passMarkOf } from '../../../lib/school/policy'

/** The student-trends endpoint reads at most 50 ids a call. */
const TREND_CHUNK = 50
const TREND_DAYS = 30

function daysBefore(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

export interface Teacher {
  staffId: string
  name: string
  role: 'lead' | 'co'
  /** The staff record's photo (`/staff/{id}/photo?v=…`), when they have one. */
  photoUrl?: string
}

export interface PeopleData {
  rows: PeopleRow[]
  summary: PeopleSummary
  thresholds: PeopleThresholds
  teachers: Teacher[]
  courseGrades: string[]
  /** A pre-primary classroom: no pass, fail or letter. */
  unjudged: boolean
  countingPolicy: CountingPolicy
  /** The server refuses attendance to anyone without this right, so nothing of it is read or shown. */
  showAttendance: boolean
  isLoading: boolean
}

export function usePeopleData(section: SectionResponseDto, schoolId: string, { enabled = true }: { enabled?: boolean } = {}): PeopleData {
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const from = daysBefore(today, TREND_DAYS)
  const showAttendance = usePermission('view', 'attendance', schoolId)

  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const course = useCourse({ courseId: section.courseId ?? '', schoolId, enabled: enabled && !!section.courseId })
  const staff = useSchoolStaff(schoolId)
  const attendancePolicy = useAttendancePolicy(showAttendance ? schoolId : '')
  const gradingPolicies = useGradingPolicies(schoolId)
  const todayRecords = useSectionAttendanceRecords({ sectionId: section.sectionId, schoolId, date: today, enabled: showAttendance && enabled && !!schoolId })
  const gradebook = useSectionGrades(section.sectionId, { schoolId }, enabled && !!schoolId)
  const unjudged = isPrePrimaryCourse(course.data?.gradeLevels)

  const students = useMemo(() => roster.data?.students ?? [], [roster.data])
  const ids = useMemo(() => students.map((s) => s.studentId).sort(), [students])
  const chunks = useMemo(() => {
    const out: string[][] = []
    for (let i = 0; i < ids.length; i += TREND_CHUNK) out.push(ids.slice(i, i + TREND_CHUNK))
    return out
  }, [ids])
  const trendQueries = useQueries({
    queries: chunks.map((chunk) => ({
      queryKey: ['attendance', 'studentTrends', schoolId, chunk.join(','), from, today],
      queryFn: ({ signal }: { signal: AbortSignal }) => getAttendanceStudentTrends(schoolId, chunk, from, today, signal),
      enabled: showAttendance && enabled && !!schoolId,
      staleTime: 10 * 60 * 1000,
    })),
  })
  const trendsReady = trendQueries.every((q) => !q.isLoading)
  const trends = useMemo(() => {
    const merged: Record<string, StudentAttendanceTrend> = {}
    for (const q of trendQueries) Object.assign(merged, q.data ?? {})
    return merged
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trendsReady, trendQueries.map((q) => q.dataUpdatedAt).join(',')])

  const thresholds = useMemo<PeopleThresholds>(() => {
    const policy = gradingPolicies.data?.find((p) => p.isDefault) ?? gradingPolicies.data?.[0]
    return {
      ...DEFAULT_THRESHOLDS,
      atRiskPct: attendancePolicy.data?.countingPolicy?.atRiskThresholdPct ?? DEFAULT_THRESHOLDS.atRiskPct,
      passMark: unjudged ? null : passMarkOf(policy),
    }
  }, [attendancePolicy.data, gradingPolicies.data, unjudged])

  const courseGrades = useMemo(() => course.data?.gradeLevels ?? [], [course.data])
  const records = useMemo(() => todayRecords.data ?? [], [todayRecords.data])
  const rows = useMemo(
    () =>
      buildPeopleRows({
        roster: students,
        trends,
        today: records,
        grades: gradebook.data?.grades ?? [],
        courseGrades,
        thresholds,
        unjudged,
      }),
    [students, trends, records, gradebook.data, courseGrades, thresholds, unjudged],
  )

  const teachers = useMemo<Teacher[]>(() => {
    const byId = new Map(flattenStaffData(staff.data).map((s) => [s.staffId, s]))
    const name = (id: string) => {
      const s = byId.get(id)
      return s ? getStaffDisplayName(s) : undefined
    }
    const lead: Teacher[] = section.primaryTeacherId
      ? [{ staffId: section.primaryTeacherId, name: section.primaryTeacherName || name(section.primaryTeacherId) || '', role: 'lead', photoUrl: byId.get(section.primaryTeacherId)?.photoUrl }]
      : []
    const co = (section.coTeacherIds ?? []).map((id): Teacher => ({ staffId: id, name: name(id) ?? '', role: 'co', photoUrl: byId.get(id)?.photoUrl }))
    return [...lead, ...co]
  }, [section.primaryTeacherId, section.primaryTeacherName, section.coTeacherIds, staff.data])

  return {
    rows,
    summary: summarizePeople(rows, records.length > 0),
    thresholds,
    teachers,
    courseGrades,
    unjudged,
    countingPolicy: attendancePolicy.data?.countingPolicy ?? {},
    showAttendance,
    isLoading: roster.isLoading,
  }
}
