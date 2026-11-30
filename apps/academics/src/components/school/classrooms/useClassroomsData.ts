/**
 * Everything the Classrooms tab shows, from endpoints that exist today:
 * every classroom of the chosen year (all pages, open and closed), course
 * grade levels and subjects, teacher names, today's attendance per classroom,
 * and each open classroom's marks for the current term. The roster, grade and
 * attendance reads share their cache keys with the classroom page.
 * Pre-primary classrooms show marks without pass, fail or letters.
 *
 * Today's state comes from each classroom's own attendance records, not the
 * attendance overview: the overview counts a student's school-day record from
 * any classroom, so a classroom nobody has marked showed as in progress
 * (edforge#1247).
 */
import { useEffect, useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { flattenSectionPages, useBulkSectionRosters, useSections } from '../../../hooks/useSections'
import { flattenCoursePages, useCourses } from '../../../hooks/useCourses'
import { flattenStaffData, getStaffDisplayName, useSchoolStaff } from '../../../hooks/useStaff'
import { useAcademicYears, useGradingPeriods } from '../../../hooks/useSchool'
import { sectionAttendanceKeys } from '../../../hooks/useSectionAttendance'
import { useBulkSectionGrades, useGradingPolicies } from '../../../hooks/useGrades'
import { getCalendarDays, getSectionAttendanceByDate, type SectionAttendanceRecord } from '../../../services/academics.service'
import { sortGradeCodes } from '../../../schemas/course.form'
import { fallbackWeekend, periodId, pickTerm, sortPeriods, type ProgressPeriod } from '../../../lib/progress'
import { classroomToday } from '../../../lib/school/attendance'
import { classroomMarks, finalizeWindowOpen } from '../../../lib/school/marks'
import { defaultPolicy, isPrePrimaryCourse, passMark } from '../../../lib/school/policy'
import type { ClassroomRow } from '../../../lib/school/classrooms'
import type { SectionWave1 } from '../../../types/wave1'
import type { ProgressGrade, ProgressRosterEntry } from '../../../lib/progress'
import { perClassroomGate } from '@edforge/api-client/request-gate'
import { schoolToday } from '@edforge/date-utils'

export type TodayKind = 'school' | 'no_school' | 'past_year'

export interface YearInfo {
  yearId: string
  name: string
  isCurrent: boolean
  startDate?: string
  endDate?: string
}

export interface ClassroomBook {
  roster: readonly ProgressRosterEntry[]
  grades: readonly ProgressGrade[]
}

export interface PolicyInfo {
  policyName: string
  letterGrades?: { letter: string; minPercentage: number; maxPercentage: number; gpaPoints: number; isPassing?: boolean; isTerminalFail?: boolean; displayName?: string }[]
  minimumPassingGrade?: number | null
  roundingRule?: 'nearest' | 'up' | 'down'
  categoryWeights?: { categoryId: string; categoryName: string; weight?: number | null }[]
}

export interface RosterStudent {
  studentId: string
  studentName?: string
  studentNumber?: string
  currentGradeLevel?: string
}

export interface ClassroomsData {
  rows: ClassroomRow[]
  /** Each open classroom's roster, once loaded. */
  rosters: Map<string, readonly RosterStudent[]>
  /** Each open classroom's attendance records for `day`, once loaded. */
  dayRecords: Map<string, readonly SectionAttendanceRecord[]>
  /** The attendance day the rows' `today` describes: `dayParam`, else the school's today. */
  day: string
  /** Each open classroom's roster and term grades, once loaded. */
  books: Map<string, ClassroomBook>
  periods: ProgressPeriod[]
  policy: PolicyInfo | null
  years: YearInfo[]
  year: YearInfo | null
  term: ProgressPeriod | null
  today: string
  todayKind: TodayKind
  calendarSystem: string
  passMark: number | null
  teachers: { staffId: string; name: string }[]
  courses: { courseId: string; name: string }[]
  staffName: (staffId: string) => string
  isLoading: boolean
}

function useAllPages<T extends { hasNextPage?: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown }>(query: T): T {
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
  return query
}

export interface ClassroomsDataOptions {
  /** Read each classroom's attendance for the day. The gradebook never shows it. */
  attendance?: boolean
}

export function useClassroomsData(
  schoolId: string,
  yearParam: string | undefined,
  termParam?: string,
  dayParam?: string,
  { attendance = true }: ClassroomsDataOptions = {},
): ClassroomsData {
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const calendarSystem = regional?.calendarSystem ?? 'gregorian'
  const day = dayParam && dayParam <= today ? dayParam : today

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo<YearInfo[]>(
    () =>
      (yearsQuery.data ?? [])
        .map((y) => ({ yearId: y.yearId, name: y.name, isCurrent: !!y.isCurrent, startDate: y.startDate, endDate: y.endDate }))
        .sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? '')),
    [yearsQuery.data],
  )
  const year = years.find((y) => y.yearId === yearParam) ?? years.find((y) => y.isCurrent) ?? years[0] ?? null
  const yearId = year?.yearId ?? ''
  const isCurrentYear = !!year?.isCurrent

  const sectionsQuery = useAllPages(useSections({ schoolId, filters: { academicYearId: yearId }, limit: 200, enabled: !!yearId }))
  const sections = useMemo(() => flattenSectionPages(sectionsQuery.data), [sectionsQuery.data])
  const coursesQuery = useAllPages(useCourses({ schoolId, limit: 100 }))
  const courseById = useMemo(() => new Map(flattenCoursePages(coursesQuery.data).map((c) => [c.courseId, c])), [coursesQuery.data])
  const staffQuery = useSchoolStaff(schoolId)
  const staffById = useMemo(() => new Map(flattenStaffData(staffQuery.data).map((s) => [s.staffId, getStaffDisplayName(s)])), [staffQuery.data])

  const calendar = useQuery({
    queryKey: ['calendar-dates', schoolId, 'range', day, day],
    queryFn: () => getCalendarDays(schoolId, day, day),
    enabled: !!schoolId && isCurrentYear,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  const calendarDay = calendar.data?.find((d) => d.date.slice(0, 10) === day)
  const isSchoolDay = calendarDay
    ? calendarDay.isInstructionalDay
    : !fallbackWeekend(calendarSystem).includes(new Date(`${day}T00:00:00Z`).getUTCDay())
  const todayKind: TodayKind = !isCurrentYear ? 'past_year' : isSchoolDay ? 'school' : 'no_school'

  const policies = useGradingPolicies(schoolId)
  const policy = defaultPolicy(policies.data)
  const pass = passMark(policy)
  const weightedCategoryIds = useMemo(
    () => (policy?.categoryWeights ?? []).filter((c) => typeof c.weight === 'number' && c.weight > 0).map((c) => c.categoryId),
    [policy],
  )

  const periodsQuery = useGradingPeriods(schoolId, yearId, !!yearId)
  const periods = useMemo(() => sortPeriods((periodsQuery.data ?? []) as ProgressPeriod[]), [periodsQuery.data])
  const termId = !periodsQuery.isFetched
    ? null
    : periods.length === 0
      ? yearId || null
      : termParam && periods.some((p) => periodId(p) === termParam)
        ? termParam
        : pickTerm(periods, today)
  const term = periods.find((p) => periodId(p) === termId) ?? null

  const openIds = useMemo(() => sections.filter((s) => s.isActive).map((s) => s.sectionId), [sections])
  const rosters = useBulkSectionRosters(openIds, schoolId)
  const grades = useBulkSectionGrades(openIds, { schoolId, termId: termId ?? undefined }, !!termId)
  const todayRecords = useQueries({
    queries: openIds.map((sectionId) => ({
      queryKey: sectionAttendanceKeys.records(sectionId, schoolId, day),
      queryFn: ({ signal }) =>
        perClassroomGate(async () => (await getSectionAttendanceByDate(sectionId, schoolId, day)).items, signal),
      enabled: attendance && !!schoolId && todayKind === 'school',
      staleTime: 30 * 1000,
    })),
  })
  const windowOpen = finalizeWindowOpen(term, today)

  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
  const rows = useMemo<ClassroomRow[]>(() => {
    const at = new Map(openIds.map((id, i) => [id, i]))
    return sections.map((s) => {
      const course = s.courseId ? courseById.get(s.courseId) : undefined
      const gradeLevels = sortGradeCodes(course?.gradeLevels ?? [])
      const prePrimary = isPrePrimaryCourse(gradeLevels)
      const i = at.get(s.sectionId)
      const roster = i === undefined ? undefined : rosters[i]?.data
      const book = i === undefined ? undefined : grades[i]?.data
      const marks =
        s.isActive && roster && book
          ? classroomMarks({ roster: roster.students ?? [], grades: book.grades ?? [], passMark: pass, prePrimary, weightedCategoryIds, windowOpen })
          : null
      const records = i === undefined ? undefined : todayRecords[i]?.data
      const onRoster = roster ? new Set((roster.students ?? []).map((x) => x.studentId)) : null
      const recorded = new Set((records ?? []).map((r) => r.studentId).filter((id) => !onRoster || onRoster.has(id))).size
      const total = onRoster ? onRoster.size : s.currentEnrollment
      const meetings = (s as SectionWave1).meetings ?? []
      const meetsToday = meetings.length === 0 || meetings.some((m) => m.dayOfWeek === weekday)
      const todayState =
        todayKind === 'school' ? classroomToday({ studentCount: total, recordedCount: recorded }, meetsToday) : { state: 'off' as const, recorded: 0, total }
      return {
        id: s.sectionId,
        title: s.sectionName || `${s.courseName || s.courseCode || ''} ${s.sectionNumber}`.trim(),
        courseId: s.courseId ?? null,
        courseName: s.courseName ?? course?.courseName ?? '',
        courseCode: s.courseCode ?? course?.courseCode ?? '',
        subjectArea: s.subjectArea ?? course?.subjectArea,
        grades: gradeLevels,
        teacherId: s.primaryTeacherId,
        teacherName: s.primaryTeacherName || staffById.get(s.primaryTeacherId) || '—',
        coTeacherIds: s.coTeacherIds ?? [],
        enrolled: s.currentEnrollment,
        max: s.maxEnrollment,
        isActive: s.isActive,
        period: s.periodName ?? null,
        room: s.roomNumber ?? s.locationRoomNumber ?? null,
        today: todayState,
        marks,
        prePrimary,
        hasMeetings: meetings.length > 0,
      }
    })
  }, [sections, openIds, courseById, rosters, grades, todayRecords, pass, weightedCategoryIds, windowOpen, todayKind, weekday, staffById])

  const rosterMap = useMemo(() => {
    const map = new Map<string, readonly RosterStudent[]>()
    openIds.forEach((id, i) => {
      const roster = rosters[i]?.data
      if (roster) map.set(id, (roster.students ?? []) as RosterStudent[])
    })
    return map
  }, [openIds, rosters])
  const dayRecords = useMemo(() => {
    const map = new Map<string, readonly SectionAttendanceRecord[]>()
    openIds.forEach((id, i) => {
      const records = todayRecords[i]?.data
      if (records) map.set(id, records)
    })
    return map
  }, [openIds, todayRecords])

  const books = useMemo(() => {
    const map = new Map<string, ClassroomBook>()
    openIds.forEach((id, i) => {
      const roster = rosters[i]?.data
      const book = grades[i]?.data
      if (roster && book) map.set(id, { roster: roster.students ?? [], grades: book.grades ?? [] })
    })
    return map
  }, [openIds, rosters, grades])

  const teachers = useMemo(() => {
    const ids = new Set(rows.flatMap((r) => [r.teacherId, ...r.coTeacherIds]))
    return [...ids]
      .map((staffId) => ({ staffId, name: rows.find((r) => r.teacherId === staffId)?.teacherName ?? staffById.get(staffId) ?? '—' }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [rows, staffById])
  const courses = useMemo(() => {
    const seen = new Map<string, string>()
    for (const r of rows) if (r.courseId && !seen.has(r.courseId)) seen.set(r.courseId, r.courseName || r.courseCode)
    return [...seen].map(([courseId, name]) => ({ courseId, name })).sort((a, b) => a.name.localeCompare(b.name))
  }, [rows])

  return {
    rows,
    rosters: rosterMap,
    dayRecords,
    day,
    books,
    periods,
    policy: policy as PolicyInfo | null,
    years,
    year,
    term,
    today,
    todayKind,
    calendarSystem,
    passMark: pass,
    teachers,
    courses,
    staffName: (staffId) => staffById.get(staffId) ?? '—',
    isLoading: yearsQuery.isLoading || (!!yearId && (sectionsQuery.isLoading || !!sectionsQuery.hasNextPage)),
  }
}
