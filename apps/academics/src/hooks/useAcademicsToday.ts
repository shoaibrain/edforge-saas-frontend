/**
 * The Academics overview's reads (P-3 `academics`, S10-01), the same at every
 * width. Each one is shared with the place it summarises, so opening that
 * place reads nothing twice:
 *
 * - the current year (the shell read it at boot);
 * - the day's attendance overview: the Attendance column, its classrooms
 *   and today's figures by grade (Classrooms and Today read the same). The
 *   year's classroom list is no longer read here (Round 4, Anchor 2): the
 *   overview names the classrooms expected today;
 * - the dashboard overview: students enrolled this year (the one student
 *   count) and by grade, for the grade rollup;
 * - the year's terms: term progress and the at-risk window;
 * - the at-risk list, term to date (with the year's terms);
 * - the year's exams, and the draft cards of the ones with results built;
 * - the calendar's next blocks, for Coming up.
 *
 * A figure whose read is refused or failed is left out, never shown as 0.
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { usePermission, usePermissionCheck } from '@edforge/abac'
import { LOW_ATTENDANCE_THRESHOLD } from '@edforge/config/attendance'
import { addIsoDays, useSchoolToday } from '@edforge/date-utils'
import { scaleCounts, type ScaleRoom } from '@edforge/ui'
import { getCalendarBlocks } from '../services/academics.service'
import { useAcademicsOverview, useAtRiskStudents } from './useAcademicsOverview'
import { useAttendanceOverview } from './useAttendance'
import { schoolMarked } from '../lib/school/attendance'
import { useCurrentAcademicYear, useGradingPeriods } from './useSchool'
import { useYearExams } from './useExams'
import { useExamBuckets } from './useExamBuckets'
import { useSectionsSummary } from './useSections'
import { useExamPermissions } from './useExamsContext'
import { classroomsToday, comingUp, type ComingUpItem } from '../lib/overview/academics-today'
import { examPipeline, gradeRollup, termProgress, type ExamPipeline, type GradeRollupRow, type TermProgress } from '../lib/overview/academics-rollup'

/** How far ahead Coming up looks. */
const COMING_UP_DAYS = 60

export interface AcademicsToday {
  schoolId: string
  today: string
  /** The school has no current year (the page says so). */
  noYear: boolean
  /** The current year could not be read, so nothing else can be: the page says so and offers Try again (S13-09). */
  failed: boolean
  retry: () => void
  yearName: string | null
  /** The classrooms expected today; null while unknown or not the reader's to see. */
  rooms: ScaleRoom[] | null
  /** The band's first reads are still on their way. */
  settling: boolean
  attendance: {
    allowed: boolean
    /** The calendar says the school is closed today. */
    noSchool: boolean
    /** Students marked of the students enrolled, and absent; null when not known. */
    students: { marked: number; enrolled: number; absent: number } | null
    classrooms: { taken: number; total: number } | null
  }
  /** Students below the threshold, term to date; null while unknown or not the reader's. */
  atRisk: { count: number; thisTerm: boolean } | { failed: true; retry: () => void } | null
  /** Exams ready to publish and their draft cards (null until every one is counted). */
  exams: { ready: number; cards: { count: number; capped: boolean } | null } | null
  /** Students enrolled this year. */
  students: number | null
  /** One row per grade, in the school's grade order: enrolled and today. Empty when nothing is known. */
  grades: GradeRollupRow[]
  /** How far through the current term today is; null outside every term or not known. */
  term: TermProgress | null
  /** The year's exams by stage; null while unknown or not the reader's. */
  pipeline: ExamPipeline | null
  /** The next four dates; null while unknown or not the reader's. */
  comingUp: ComingUpItem[] | null
  can: { students: boolean; exams: boolean; calendar: boolean; courses: boolean; setUpYear: boolean; setUpSchool: boolean }
}

export function useAcademicsToday(schoolId: string): AcademicsToday {
  const today = useSchoolToday()
  const router = useRouter()
  const check = usePermissionCheck()
  const canAttendance = usePermission('view', 'attendance', schoolId || undefined)
  const canStudents = usePermission('view', 'enrollment', schoolId || undefined)
  const canCalendar = usePermission('view', 'calendar', schoolId || undefined)
  const canCourses = usePermission('view', 'courses', schoolId || undefined)
  const examPerms = useExamPermissions(schoolId)

  const year = useCurrentAcademicYear(schoolId, !!schoolId)
  const yearId = year.data?.yearId ?? ''
  const overview = useAttendanceOverview({ schoolId, academicYearId: yearId, date: today, enabled: canAttendance && !!yearId })
  // The year's open classrooms, the set Today narrows the overview to; without them an old homeroom row would count here and not there (#1098).
  const openRooms = useSectionsSummary({ schoolId, academicYearId: yearId }, canAttendance && !!yearId)
  const dashboard = useAcademicsOverview(schoolId || null, yearId || undefined)
  const alerts = useAtRiskStudents(schoolId || null, canAttendance ? yearId || undefined : undefined)
  const periods = useGradingPeriods(schoolId, yearId, (canAttendance || examPerms.view) && !!yearId)
  const examRead = useYearExams(schoolId, yearId, examPerms.view && !!yearId)
  const exams = examPerms.view ? (examRead.data?.items ?? null) : null
  // Draft card counts come on the exam list (#976 QA P1-1): no result-card read per exam.
  const buckets = useExamBuckets(exams, examPerms)
  const until = addIsoDays(today, COMING_UP_DAYS)
  const blocks = useQuery({
    queryKey: ['academics', 'overview', 'calendar-blocks', schoolId, today, until],
    queryFn: ({ signal }) => getCalendarBlocks(schoolId, today, until, signal),
    enabled: !!schoolId && canCalendar,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  const rooms = useMemo(
    () =>
      canAttendance
        ? classroomsToday(overview.data, openRooms.data?.items, openRooms.isError, (id, taken) =>
            router.buildLocation({ to: '/classrooms/$sectionId', params: { sectionId: id }, search: (taken ? {} : { tab: 'progress', mode: 'attendance' }) as never } as never).publicHref,
          )
        : null,
    [canAttendance, overview.data, openRooms.data, openRooms.isError, router],
  )

  const noSchool = overview.data?.isInstructionalDay === false
  const summary = overview.data?.todaySummary ?? dashboard.todayAttendanceSummary
  // One "X of N students marked" across Academics and Students (#976 QA P0-2): the school's enrolled, not classroom rosters.
  const marked = schoolMarked(summary)
  const students = summary && marked ? { ...marked, absent: summary.absent } : null
  const counts = rooms && rooms.length > 0 ? scaleCounts(rooms) : null

  const termBegun = (periods.data ?? []).some((p) => p.startDate && p.startDate.slice(0, 10) <= today)
  // A count only from a list that was read: a failed or waiting read is not zero students.
  const atRiskAsked = canAttendance && !!yearId && !periods.isPending

  const settling = !!schoolId && (year.isLoading || (canAttendance && !!yearId && (overview.isLoading || openRooms.isLoading)) || dashboard.isLoading)

  const coming = useMemo(
    () => (canCalendar && blocks.isSuccess && (!examPerms.view || examRead.data) ? comingUp(today, blocks.data, exams ?? []) : null),
    [canCalendar, blocks.isSuccess, blocks.data, examPerms.view, examRead.data, exams, today],
  )

  const grades = useMemo(
    () => gradeRollup(canStudents ? dashboard.enrollmentByGradeLevel : null, canAttendance && !noSchool ? overview.data?.todaySummary?.byGradeLevel : null),
    [canStudents, dashboard.enrollmentByGradeLevel, canAttendance, noSchool, overview.data],
  )
  const pipeline = useMemo(() => (exams && examRead.data ? examPipeline(exams, buckets.readyIds.length) : null), [exams, examRead.data, buckets.readyIds.length])

  return {
    schoolId,
    today,
    noYear: year.isSuccess && !year.data,
    failed: year.isError,
    retry: () => void year.refetch(),
    yearName: year.data?.name ?? null,
    rooms: noSchool ? null : rooms,
    settling,
    attendance: {
      allowed: canAttendance,
      noSchool,
      students: noSchool ? null : students,
      classrooms: !noSchool && counts ? { taken: counts.taken, total: counts.classrooms } : null,
    },
    atRisk: !atRiskAsked
      ? null
      : alerts.isRead
        ? { count: alerts.totalAtRiskCount ?? alerts.students.filter((s) => s.attendanceRate != null && s.attendanceRate < LOW_ATTENDANCE_THRESHOLD).length, thisTerm: termBegun }
        : alerts.isError
          ? { failed: true, retry: alerts.retry }
          : null,
    exams: exams && examRead.data ? { ready: buckets.readyIds.length, cards: buckets.cards } : null,
    students: canStudents ? dashboard.totalEnrolled : null,
    grades,
    term: periods.data ? termProgress(periods.data, today) : null,
    pipeline,
    comingUp: coming,
    can: {
      students: canStudents,
      exams: examPerms.view,
      calendar: canCalendar,
      courses: canCourses,
      setUpYear: check({ action: 'edit', resource: 'scheduling', schoolId }),
      setUpSchool: check({ action: 'view', resource: 'settings:school', schoolId }),
    },
  }
}
