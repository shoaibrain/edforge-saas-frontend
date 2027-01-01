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
 *
 * With `summary` (the Classrooms list and the Gradebook table, NET-1 #752)
 * the per-classroom roster, gradebook and day reads are replaced by one
 * `GET /academics/sections/summary`: the same roster count and recorded count
 * per classroom (roster students only), the term's marks (average, graded,
 * passing, assessments, entered and blank cells, zero on everything, ready),
 * the teacher's name and whether the day is a school day. The one-day
 * calendar read is then made only when the summary cannot say, and the staff
 * list only when a classroom has a teacher the summary does not name (a
 * co-teacher). `rosters`, `dayRecords` and `books` stay empty then; the
 * Gradebook's Insights view, which needs every book, does not ask for the
 * summary.
 */
import { useEffect, useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { flattenSectionPages, useBulkSectionRosters, useSections, useSectionsSummary } from '../../../hooks/useSections'
import { flattenCoursePages, useCourses } from '../../../hooks/useCourses'
import { flattenStaffData, getStaffDisplayName, useSchoolStaff } from '../../../hooks/useStaff'
import { useAcademicYears, useGradingPeriods } from '../../../hooks/useSchool'
import { sectionAttendanceKeys } from '../../../hooks/useSectionAttendance'
import { useBulkSectionGrades, useGradingPolicies } from '../../../hooks/useGrades'
import { getCalendarDays, getSectionAttendanceByDate, type SectionAttendanceRecord } from '../../../services/academics.service'
import { isOpenClassroom } from '@edforge/types'
import { sortGradeCodes } from '../../../schemas/course.form'
import { periodId, pickTerm, sortPeriods, type ProgressPeriod } from '../../../lib/progress'
import { useWeekend } from '../../../hooks/useSchoolDays'
import { classroomToday } from '../../../lib/school/attendance'
import { classroomMarks, finalizeWindowOpen, summaryMarks } from '../../../lib/school/marks'
import { defaultPolicy, isPrePrimaryCourse, passMark } from '../../../lib/school/policy'
import type { ClassroomRow } from '../../../lib/school/classrooms'
import type { SectionWave1 } from '../../../types/wave1'
import type { ProgressGrade, ProgressRosterEntry } from '../../../lib/progress'
import { perClassroomGate } from '@edforge/api-client/request-gate'
import { schoolToday } from '@edforge/date-utils'
import type { SectionSummaryItemDto } from '@aibrains/shared-types'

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
  /** With `summary`: every open classroom's figures for `day` from the one sections summary, once loaded. */
  summaryItems: readonly SectionSummaryItemDto[] | null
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
  /** The year's classrooms could not be read (S13-09): the list says so and offers Try again. */
  isError: boolean
  retry: () => void
}

function useAllPages<T extends { data?: { pages: unknown[] }; hasNextPage?: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown }>(query: T): T {
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  // A page that arrives before "fetching" is ever drawn changes only the page count.
  const pages = query.data?.pages.length
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, pages])
  return query
}

export interface ClassroomsDataOptions {
  /** Read each classroom's attendance for the day. The gradebook never shows it. */
  attendance?: boolean
  /**
   * Read every classroom's figures from the one sections summary instead of a
   * roster, a gradebook and a day's records per classroom (NET-1).
   */
  summary?: boolean
}

export function useClassroomsData(
  schoolId: string,
  yearParam: string | undefined,
  termParam?: string,
  dayParam?: string,
  { attendance = true, summary = false }: ClassroomsDataOptions = {},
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
  const coursesQuery = useAllPages(useCourses({ schoolId, limit: 200 }))
  const courseById = useMemo(() => new Map(flattenCoursePages(coursesQuery.data).map((c) => [c.courseId, c])), [coursesQuery.data])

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

  const openIds = useMemo(() => sections.filter((s) => isOpenClassroom(s)).map((s) => s.sectionId), [sections])
  // With the summary, no classroom is read one by one.
  const detailIds = useMemo(() => (summary ? [] : openIds), [summary, openIds])
  const rosters = useBulkSectionRosters(detailIds, schoolId)
  const grades = useBulkSectionGrades(detailIds, { schoolId, termId: termId ?? undefined }, !!termId)
  const summaryQuery = useSectionsSummary(
    { schoolId, academicYearId: yearId, date: day, ...(termId ? { termId } : {}) },
    summary && !!yearId && termId !== null,
  )
  const summaryById = useMemo(() => new Map((summaryQuery.data?.items ?? []).map((item) => [item.sectionId, item])), [summaryQuery.data])
  const windowOpen = finalizeWindowOpen(term, today)

  // Teacher names: the section's, else the summary's; the staff list only for the rest.
  const unnamedTeacher = useMemo(
    () =>
      sections.some(
        (s) => !!s.primaryTeacherId && !s.primaryTeacherName && !summaryById.get(s.sectionId)?.primaryTeacherName,
      ) || sections.some((s) => (s.coTeacherIds ?? []).length > 0),
    [sections, summaryById],
  )
  const needStaff = !summary || (!sectionsQuery.isLoading && !sectionsQuery.hasNextPage && summaryQuery.isFetched && unnamedTeacher)
  const staffQuery = useSchoolStaff(schoolId, needStaff)
  const staffById = useMemo(() => new Map(flattenStaffData(staffQuery.data).map((s) => [s.staffId, getStaffDisplayName(s)])), [staffQuery.data])

  // Whether the day is a school day: the summary's flag, else the school's calendar for the day.
  const summaryDay = summary ? summaryQuery.data?.isSchoolDay : undefined
  const calendar = useQuery({
    queryKey: ['calendar-dates', schoolId, 'range', day, day],
    queryFn: () => getCalendarDays(schoolId, day, day),
    enabled: !!schoolId && isCurrentYear && (!summary || (summaryQuery.isFetched && typeof summaryDay !== 'boolean')),
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  const calendarDay = calendar.data?.find((d) => d.date.slice(0, 10) === day)
  const { weekend } = useWeekend(schoolId, calendar.isFetched && !calendarDay)
  const isSchoolDay =
    typeof summaryDay === 'boolean'
      ? summaryDay
      : calendarDay
        ? calendarDay.isInstructionalDay
        : !weekend.includes(new Date(`${day}T00:00:00Z`).getUTCDay())
  const todayKind: TodayKind = !isCurrentYear ? 'past_year' : isSchoolDay ? 'school' : 'no_school'
  const todayRecords = useQueries({
    queries: detailIds.map((sectionId) => ({
      queryKey: sectionAttendanceKeys.records(sectionId, schoolId, day),
      queryFn: ({ signal }) =>
        perClassroomGate(async () => (await getSectionAttendanceByDate(sectionId, schoolId, day)).items, signal),
      enabled: attendance && !!schoolId && todayKind === 'school',
      staleTime: 30 * 1000,
    })),
  })

  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
  const rows = useMemo<ClassroomRow[]>(() => {
    const at = new Map(detailIds.map((id, i) => [id, i]))
    return sections.map((s) => {
      const course = s.courseId ? courseById.get(s.courseId) : undefined
      const gradeLevels = sortGradeCodes(course?.gradeLevels ?? [])
      const prePrimary = isPrePrimaryCourse(gradeLevels)
      const i = at.get(s.sectionId)
      const open = isOpenClassroom(s)
      const item = summary && open ? summaryById.get(s.sectionId) : undefined
      const roster = i === undefined ? undefined : rosters[i]?.data
      const book = i === undefined ? undefined : grades[i]?.data
      const marks = !open
        ? null
        : summary
          ? item
            ? summaryMarks(item.gradebook ?? { gradedStudentCount: 0, finalizedCount: 0, passingCount: 0, averagePercentage: null }, { studentCount: item.studentCount, prePrimary, windowOpen })
            : null
          : roster && book
            ? classroomMarks({ roster: roster.students ?? [], grades: book.grades ?? [], passMark: pass, prePrimary, weightedCategoryIds, windowOpen })
            : null
      const records = i === undefined ? undefined : todayRecords[i]?.data
      const onRoster = roster ? new Set((roster.students ?? []).map((x) => x.studentId)) : null
      const recorded = item
        ? item.attendance.recordedCount
        : new Set((records ?? []).map((r) => r.studentId).filter((id) => !onRoster || onRoster.has(id))).size
      const total = item ? item.studentCount : onRoster ? onRoster.size : s.currentEnrollment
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
        teacherName: s.primaryTeacherName || item?.primaryTeacherName || (s.primaryTeacherId ? staffById.get(s.primaryTeacherId) : undefined) || '—',
        coTeacherIds: s.coTeacherIds ?? [],
        enrolled: s.currentEnrollment,
        max: s.maxEnrollment,
        isActive: open,
        period: s.periodName ?? null,
        room: s.roomNumber ?? s.locationRoomNumber ?? null,
        today: todayState,
        marks,
        prePrimary,
        hasMeetings: meetings.length > 0,
      }
    })
  }, [sections, detailIds, summary, summaryById, courseById, rosters, grades, todayRecords, pass, weightedCategoryIds, windowOpen, todayKind, weekday, staffById])

  const rosterMap = useMemo(() => {
    const map = new Map<string, readonly RosterStudent[]>()
    detailIds.forEach((id, i) => {
      const roster = rosters[i]?.data
      if (roster) map.set(id, (roster.students ?? []) as RosterStudent[])
    })
    return map
  }, [detailIds, rosters])
  const dayRecords = useMemo(() => {
    const map = new Map<string, readonly SectionAttendanceRecord[]>()
    detailIds.forEach((id, i) => {
      const records = todayRecords[i]?.data
      if (records) map.set(id, records)
    })
    return map
  }, [detailIds, todayRecords])

  const books = useMemo(() => {
    const map = new Map<string, ClassroomBook>()
    detailIds.forEach((id, i) => {
      const roster = rosters[i]?.data
      const book = grades[i]?.data
      if (roster && book) map.set(id, { roster: roster.students ?? [], grades: book.grades ?? [] })
    })
    return map
  }, [detailIds, rosters, grades])

  const teachers = useMemo(() => {
    const ids = new Set(rows.flatMap((r) => [r.teacherId, ...r.coTeacherIds]))
    return [...ids]
      .filter((staffId): staffId is string => Boolean(staffId))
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
    summaryItems: summary ? (summaryQuery.data?.items ?? null) : null,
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
    isError: yearsQuery.isError || sectionsQuery.isError,
    retry: () => void (yearsQuery.isError ? yearsQuery.refetch() : sectionsQuery.refetch()),
  }
}
