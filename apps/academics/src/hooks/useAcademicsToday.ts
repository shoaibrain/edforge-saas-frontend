/**
 * The Academics overview's reads (P-3 `academics`, S10-01), the same at every
 * width. Each one is shared with the place it summarises, so opening that
 * place reads nothing twice:
 *
 * - the current year (the shell read it at boot);
 * - the day's attendance overview and the year's classrooms: the picture
 *   strip and the Attendance column (Classrooms and Today read the same);
 * - the dashboard overview: students enrolled this year (the one student count);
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
import { useAllSchoolSections } from './useSections'
import { useYearExams } from './useExams'
import { useExamBuckets } from './useExamBuckets'
import { useExamPermissions } from './useExamsContext'
import { classroomsToday, comingUp, type ComingUpItem } from '../lib/overview/academics-today'

/** How far ahead Coming up looks. */
export const COMING_UP_DAYS = 60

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
  atRisk: { count: number; thisTerm: boolean } | null
  /** Exams ready to publish and their draft cards (null until every one is counted). */
  exams: { ready: number; cards: { count: number; capped: boolean } | null } | null
  /** Students enrolled this year. */
  students: number | null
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
  const classrooms = useAllSchoolSections(schoolId, canAttendance && yearId ? yearId : undefined)
  const dashboard = useAcademicsOverview(schoolId || null, yearId || undefined)
  const alerts = useAtRiskStudents(schoolId || null, canAttendance ? yearId || undefined : undefined)
  const periods = useGradingPeriods(schoolId, yearId, canAttendance && !!yearId)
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
        ? classroomsToday(overview.data, classrooms.isLoading ? undefined : classrooms.sections, classrooms.isError, (id, taken) =>
            router.buildLocation({ to: '/classrooms/$sectionId', params: { sectionId: id }, search: (taken ? {} : { tab: 'progress', mode: 'attendance' }) as never } as never).publicHref,
          )
        : null,
    [canAttendance, overview.data, classrooms.isLoading, classrooms.sections, classrooms.isError, router],
  )

  const noSchool = overview.data?.isInstructionalDay === false
  const summary = overview.data?.todaySummary ?? dashboard.todayAttendanceSummary
  // One "X of N students marked" across Academics and Students (#976 QA P0-2): the school's enrolled, not classroom rosters.
  const marked = schoolMarked(summary)
  const students = summary && marked ? { ...marked, absent: summary.absent } : null
  const counts = rooms && rooms.length > 0 ? scaleCounts(rooms) : null

  const termBegun = (periods.data ?? []).some((p) => p.startDate && p.startDate.slice(0, 10) <= today)
  const atRiskKnown = canAttendance && !!yearId && !alerts.isLoading && !periods.isPending

  const settling = !!schoolId && (year.isLoading || (canAttendance && !!yearId && (overview.isLoading || classrooms.isLoading)) || dashboard.isLoading)

  const coming = useMemo(
    () => (canCalendar && blocks.isSuccess && (!examPerms.view || examRead.data) ? comingUp(today, blocks.data, exams ?? []) : null),
    [canCalendar, blocks.isSuccess, blocks.data, examPerms.view, examRead.data, exams, today],
  )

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
    atRisk: atRiskKnown ? { count: alerts.students.filter((s) => s.attendanceRate < LOW_ATTENDANCE_THRESHOLD).length, thisTerm: termBegun } : null,
    exams: exams && examRead.data ? { ready: buckets.readyIds.length, cards: buckets.cards } : null,
    students: canStudents ? dashboard.totalEnrolled : null,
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
