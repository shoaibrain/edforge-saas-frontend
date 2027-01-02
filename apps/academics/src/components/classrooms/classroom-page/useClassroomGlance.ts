/**
 * What the classroom's pushed screen shows on a phone (spec #756 §6.3, board
 * D7): its header, its three groups and whether the dock offers Take
 * attendance and Enter marks.
 *
 * Every read but one is keyed by the classroom alone, so they all start in the
 * first frame, beside each other, while the section itself is still on its
 * way (seeded from the list: SH-5). Each shares its cache with the page that
 * owns it (People, Classwork, Progress, the attendance step, the classroom
 * form), so opening those next reads nothing again. The one read that waits
 * is the students' attendance over the last 30 days, which needs the roster's
 * ids; People reads the same keys.
 */
import { namedGrade } from '../../../lib/grade-sections'
import { useContext, useMemo } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CourseResponseDto, SectionResponseDto } from '@aibrains/shared-types'
import { ABACContext, usePermission } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { addIsoDays, schoolToday } from '@edforge/date-utils'
import { courseKeys, useCourse } from '../../../hooks/useCourses'
import { useSectionRoster } from '../../../hooks/useSections'
import { useSectionAttendanceRecords } from '../../../hooks/useSectionAttendance'
import { attendanceKeys } from '../../../hooks/useAttendance'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { useDayStatus } from '../../../hooks/useDayStatus'
import { useClassworkItems } from '../../../hooks/useClasswork'
import { useGradingPeriods } from '../../../hooks/useSchool'
import { useYearExams } from '../../../hooks/useExams'
import { useExamCoursesFor } from '../../../hooks/useExamCourses'
import { useSectionGrades } from '../../../hooks/useGrades'
import { staffKeys } from '../../../hooks/useStaff'
import { getOwnStaffId } from '../../../services/staff.service'
import { getAttendanceStudentTrends, type AttendanceOverviewResponse, type AttendanceStatus, type StudentAttendanceTrend } from '../../../services/academics.service'
import { summarizeByBucket } from '../../attendance/attendanceStatus'
import { sortGradeCodes } from '../../../schemas/course.form'
import { meetingsOf } from '../../../lib/classroom-rules'
import type { ProgressPeriod } from '../../../lib/progress'
import {
  MONTH_DAYS,
  currentTopic,
  dayIdOf,
  findCached,
  monthAttendance,
  periodToday,
  takenToday,
  termMarks,
  termOf,
  termExamPaper,
  type TermExamPaper,
  timetableOf,
  type PeriodToday,
  type Timetable,
} from '../../../lib/classroom-glance'

/** The student-trends endpoint reads at most 50 ids a call. */
const TREND_CHUNK = 50

export interface ClassroomGlance {
  /** The course's first grade code ("7"), null when it has none; undefined while it loads. */
  grade: string | null | undefined
  /** Every grade of the course, in the school's order; undefined while it loads. */
  grades: string[] | undefined
  /** The person teaches here (teacher of record or co-teacher). */
  teaches: boolean
  /** The person is the teacher of record. */
  isClassTeacher: boolean
  /** Names for the faces, in roster order; undefined while the roster loads, empty when it fails. */
  names: string[] | undefined
  /** Student id + name pairs for the face stack, in roster order. */
  faces?: { id: string; name: string }[] | undefined
  /** Today: marked, not marked, or not known yet (null). Null on a day off: nothing is owed. */
  taken: boolean | null
  /** Today is not a school day (a holiday or the weekly day off): its name, if any. Null on a school day or when unknown. */
  dayOff: { name: string | null } | null
  /** Today's marks could not be read: the row stops waiting and shows what is known. */
  attendanceFailed: boolean
  /** Students marked present today, once today's marks are in, or from the class list's overview before. */
  presentToday: number | undefined
  /** Undefined while the school's periods load. */
  period: PeriodToday | undefined
  /** Null when the classroom has no topic; undefined while classwork loads. */
  topic: string | null | undefined
  /** Undefined while a classroom saved with one period waits for the school's days. */
  timetable: Timetable | undefined
  /** The term marks are entered for; undefined while the terms load. */
  term: { id: string; name: string | null } | null | undefined
  /** The term exam's paper for this class; undefined while it loads. */
  examPaper: TermExamPaper | undefined
  /** Undefined while the marks or the roster load; null when they could not be read. */
  marks: { entered: number; total: number; allFinal: boolean } | null | undefined
  /** Undefined while the students' attendance loads; null when it could not be read. */
  month: { rate: number | null; absent3: number; days?: { recorded: number; expected: number } } | null | undefined
}

type CachedOverview = readonly [readonly unknown[], AttendanceOverviewResponse | undefined]

/**
 * Today's marked count, and who attended when the server counts them
 * (`presentCount`), from the attendance overview the class list already
 * read, if it did.
 */
function seededDay(overviews: readonly CachedOverview[], today: string, sectionId: string): { recorded: number; present?: number } | undefined {
  for (const [key, data] of overviews) {
    // attendanceKeys.overview(schoolId, yearId, date): the date is the key's last part.
    if (key[key.length - 1] !== today || !data) continue
    const row = data.sectionCompletion?.sections?.find((s) => s.sectionId === sectionId)
    if (row) return { recorded: row.recordedCount, ...(row.presentCount !== undefined && { present: row.presentCount }) }
  }
  return undefined
}

export function useClassroomGlance(section: SectionResponseDto, schoolId: string): ClassroomGlance {
  const client = useQueryClient()
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const day = useDayStatus(schoolId, today)
  const userId = useContext(ABACContext)?.user?.id
  const sectionId = section.sectionId
  const on = !!schoolId
  // The server refuses attendance to anyone without the right to view it.
  const mayReadAttendance = usePermission('view', 'attendance', schoolId)

  // Header: the grade comes from the course, which the class list usually holds already.
  const listedCourse = useMemo(
    () => (section.courseId ? findCached<CourseResponseDto>(client.getQueriesData({ queryKey: courseKeys.lists() }), (c) => c.courseId === section.courseId) : undefined),
    [client, section.courseId],
  )
  const course = useCourse({ courseId: section.courseId ?? '', schoolId, enabled: on && !!section.courseId && !listedCourse })
  const own = useQuery({ queryKey: staffKeys.own(userId ?? ''), queryFn: () => getOwnStaffId(userId!), enabled: !!userId, staleTime: Infinity, retry: false })
  const roster = useSectionRoster({ sectionId, schoolId, enabled: on })

  // Today.
  const records = useSectionAttendanceRecords({ sectionId, schoolId, date: today, enabled: on && mayReadAttendance })
  const seed = useMemo(
    () => seededDay(client.getQueriesData<AttendanceOverviewResponse>({ queryKey: [...attendanceKeys.all, 'overview', schoolId] }), today, sectionId),
    [client, schoolId, today, sectionId],
  )
  const periods = useSchoolClassPeriods(schoolId, on)
  // A classroom saved with one period and no days meets in it on every school day.
  const onePeriod = !section.meetings?.length && !!section.classPeriodId
  const schoolDays = useSchoolDays(schoolId, on && onePeriod)
  const meetings = meetingsOf(section, schoolDays.days)
  const classwork = useClassworkItems(sectionId, schoolId, on)

  // Progress.
  const terms = useGradingPeriods(schoolId, section.academicYearId, on)
  const grades = useSectionGrades(sectionId, { schoolId }, on)
  const ids = useMemo(() => (roster.data?.students ?? []).map((s) => s.studentId).sort(), [roster.data])
  const chunks = useMemo(() => {
    const out: string[][] = []
    for (let i = 0; i < ids.length; i += TREND_CHUNK) out.push(ids.slice(i, i + TREND_CHUNK))
    return out
  }, [ids])
  // The same keys as People's: one read serves both.
  const from = addIsoDays(today, -MONTH_DAYS)
  const trends = useQueries({
    queries: chunks.map((chunk) => ({
      queryKey: ['attendance', 'studentTrends', schoolId, chunk.join(','), from, today],
      queryFn: ({ signal }: { signal: AbortSignal }) => getAttendanceStudentTrends(schoolId, chunk, from, today, signal),
      enabled: on && mayReadAttendance,
      staleTime: 10 * 60 * 1000,
    })),
  })

  const staffId = own.data ?? null
  const courseData = listedCourse ?? course.data
  const students = roster.data?.students
  const marked = records.data
  const term = terms.isSuccess ? termOf((terms.data ?? []) as ProgressPeriod[], today, section.academicYearId) : terms.isError ? null : undefined
  const gradeCode = courseData ? namedGrade(section.sectionNumber ?? '', sortGradeCodes(courseData.gradeLevels ?? []), section.courseName ?? '') || null : null
  const termId = term?.id ?? ''
  const yearExams = useYearExams(schoolId, section.academicYearId ?? '', on && !!termId)
  const termExams = useMemo(
    () => (yearExams.data?.items ?? []).filter((e) => e.termId === termId && (!gradeCode || !e.gradeLevels?.length || e.gradeLevels.includes(gradeCode))),
    [yearExams.data, termId, gradeCode],
  )
  const examPapers = useExamCoursesFor(
    useMemo(() => termExams.map((e) => e.examId), [termExams]),
    schoolId,
    on && !!courseData,
  )
  let month: ClassroomGlance['month']
  if (roster.isError || trends.some((q) => q.isError)) month = null
  else if (roster.isSuccess && trends.every((q) => q.isSuccess)) {
    const merged: Record<string, StudentAttendanceTrend> = {}
    for (const q of trends) Object.assign(merged, q.data)
    month = monthAttendance(merged, ids)
  }

  return {
    grade: courseData ? namedGrade(section.sectionNumber ?? '', sortGradeCodes(courseData.gradeLevels ?? []), section.courseName ?? '') || null : course.isLoading ? undefined : null,
    grades: courseData ? sortGradeCodes(courseData.gradeLevels ?? []) : undefined,
    teaches: !!staffId && (section.primaryTeacherId === staffId || (section.coTeacherIds ?? []).includes(staffId)),
    isClassTeacher: !!staffId && section.primaryTeacherId === staffId,
    names: roster.isError ? [] : students?.map((s) => s.studentName?.trim() || s.studentNumber || ''),
    faces: roster.isError ? [] : students?.map((s) => ({ id: s.studentId, name: s.studentName?.trim() || s.studentNumber || '' })),
    taken: day?.school === false ? null : takenToday(marked, seed?.recorded, students ? students.length : section.currentEnrollment ?? undefined),
    dayOff: day?.school === false ? { name: day.name } : null,
    attendanceFailed: records.isError,
    // The classroom's own marks once read; until then (or when they fail) the overview's count, when it has one.
    presentToday: marked ? summarizeByBucket(marked.map((r) => r.status as AttendanceStatus)).present : seed && seed.recorded > 0 ? seed.present : undefined,
    period: day?.school === false ? { kind: 'notToday' } : periods.isSuccess && !schoolDays.isLoading ? periodToday(meetings, periods.data?.items ?? [], dayIdOf(today)) : periods.isError ? { kind: 'unset' } : undefined,
    topic: classwork.isSuccess ? currentTopic(classwork.data) : classwork.isError ? null : undefined,
    timetable: schoolDays.isLoading ? undefined : timetableOf(meetings),
    term,
    examPaper:
      term && yearExams.isSuccess && courseData
        ? termExamPaper(yearExams.data.items, examPapers.byExam, { termId, courseId: section.courseId, grade: gradeCode })
        : term === null || yearExams.isError
          ? { kind: 'noExam' }
          : undefined,
    marks:
      term === null || grades.isError || roster.isError
        ? null
        : term && grades.isSuccess && students
          ? termMarks(grades.data?.grades ?? [], term.id, students.map((s) => s.studentId))
          : undefined,
    month,
  }
}
