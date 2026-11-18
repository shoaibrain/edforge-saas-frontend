import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { getSchoolContext } from '@edforge/config/school-context-channel'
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

/** The school's calendar day (YYYY-MM-DD) in its own time zone; the device's day when unknown. */
export function schoolToday(timeZone: string | undefined, now = new Date()): string {
  try {
    if (timeZone) {
      return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
    }
  } catch {
    /* fall through */
  }
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function daysBefore(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

export interface Teacher {
  staffId: string
  name: string
  role: 'lead' | 'co'
}

export interface PeopleData {
  rows: PeopleRow[]
  summary: PeopleSummary
  thresholds: PeopleThresholds
  teachers: Teacher[]
  courseGrades: string[]
  countingPolicy: CountingPolicy
  isLoading: boolean
}

export function usePeopleData(section: SectionResponseDto, schoolId: string): PeopleData {
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const from = daysBefore(today, TREND_DAYS)

  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const course = useCourse({ courseId: section.courseId ?? '', schoolId, enabled: !!section.courseId })
  const staff = useSchoolStaff(schoolId)
  const attendancePolicy = useAttendancePolicy(schoolId)
  const gradingPolicies = useGradingPolicies(schoolId)
  const todayRecords = useSectionAttendanceRecords({ sectionId: section.sectionId, schoolId, date: today, enabled: !!schoolId })
  const gradebook = useSectionGrades(section.sectionId, { schoolId }, !!schoolId)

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
      enabled: !!schoolId,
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
      // Pre-primary classrooms are shown with marks but never judged pass or fail.
      passMark: isPrePrimaryCourse(course.data?.gradeLevels) ? null : passMarkOf(policy),
    }
  }, [attendancePolicy.data, gradingPolicies.data, course.data])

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
      }),
    [students, trends, records, gradebook.data, courseGrades, thresholds],
  )

  const teachers = useMemo<Teacher[]>(() => {
    const names = new Map(flattenStaffData(staff.data).map((s) => [s.staffId, getStaffDisplayName(s)]))
    const lead: Teacher[] = section.primaryTeacherId
      ? [{ staffId: section.primaryTeacherId, name: section.primaryTeacherName || names.get(section.primaryTeacherId) || '', role: 'lead' }]
      : []
    const co = (section.coTeacherIds ?? []).map((id): Teacher => ({ staffId: id, name: names.get(id) ?? '', role: 'co' }))
    return [...lead, ...co]
  }, [section.primaryTeacherId, section.primaryTeacherName, section.coTeacherIds, staff.data])

  return {
    rows,
    summary: summarizePeople(rows, records.length > 0),
    thresholds,
    teachers,
    courseGrades,
    countingPolicy: attendancePolicy.data?.countingPolicy ?? {},
    isLoading: roster.isLoading,
  }
}
