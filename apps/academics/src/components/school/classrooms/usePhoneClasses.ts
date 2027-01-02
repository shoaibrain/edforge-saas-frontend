/**
 * The year's classrooms as the phone reads them (#756 §6.2, P5): one row per
 * open classroom, its grade from its course, today's marks from the one
 * attendance overview read, and the grade sections they make (C-2). Shared by
 * the Academics overview's Classes tile and "Attendance by grade" (A1), the
 * Classes list (A2, A5) and the teacher's Students (A6), so moving between
 * them reads nothing twice: the classrooms and courses use the all-pages keys
 * Curriculum and the classroom pages use, and the overview is seeded from
 * Today's read of the same day.
 *
 * The day is known once the overview answered with its classrooms. "Due"
 * is what Today counts: the server's `expected` when the overview gives it,
 * whatever the saved timetable says (a classroom with no saved days can be
 * due); the timetable only when it does not. A day the calendar says the
 * school is closed has nothing due. The policy behind `expected` is the
 * overview's `effectiveMode`, when it names one: it decides how a grade
 * section's classrooms add up to its day (`gradeSections`).
 */
import { useContext, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { readApiError } from '@edforge/api-client/errors'
import { ABACContext } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { schoolToday } from '@edforge/date-utils'
import { useActiveSchoolId } from '../../../stores/app.store'
import { sortGradeCodes } from '../../../schemas/course.form'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useAttendanceOverview } from '../../../hooks/useAttendance'
import { staffKeys } from '../../../hooks/useStaff'
import { getOwnStaffId } from '../../../services/staff.service'
import { timetableDays, whenItMeets } from '../../../lib/phone-list-filters'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { DAY_IDS } from '../../../lib/classroom-rules'
import { gradeSections, type AttendanceMode, type ClassroomRow, type GradeSection, type GradeTally } from '../../../lib/grade-sections'
import type { Meeting } from '../../../lib/teacher-classes'
import type { SectionWave1 } from '../../../types/wave1'
import { englishText, useAcademicsI18n } from '../../../lib/i18n'
import { gradeName } from '../curriculum/labels'

export interface PhoneClassRow extends ClassroomRow {
  room: string | null
  /** The seats the section takes (`maxEnrollment`). */
  capacity?: number | null
  meetings: Meeting[]
  classPeriodId?: string
  courseId?: string
  coTeacherIds?: string[]
  /** The weekdays it meets on (0 = Sunday); empty while its timetable is unset. */
  days: number[]
}

export interface PhoneClasses {
  schoolId: string
  yearId: string
  /** The current year as the school names it ("2083"), for a line with no term to name. */
  yearLabel: string
  /** The school's today, "YYYY-MM-DD", and its weekday (0 = Sunday). */
  today: string
  weekday: number
  timeZone: string | undefined
  rows: PhoneClassRow[]
  sections: GradeSection[]
  /** Every grade code the classrooms use, in the school's order. */
  grades: string[]
  /** The day's overview answered with its classrooms. */
  dayKnown: boolean
  /** The students enrolled on the day, each once, as the day's overview counts them. */
  enrolled?: number
  /** The calendar does not say the school is closed today. */
  schoolDay: boolean
  /** The attendance policy the day's overview names; undefined while unknown or on an older server. */
  mode?: AttendanceMode
  /** When the day's overview was read: the "As of" time (G-3). */
  dayReadAt?: number | null
  /** The day's summary by grade (present, absent, and how many are marked when the server counts it), when known. */
  byGrade: Record<string, GradeTally> | undefined
  staffId: string | null
  /** The person's staff record is still being looked up. */
  staffLoading: boolean
  loading: boolean
  /** The year, its classrooms or the courses could not be read: no count stands in for them. */
  error: boolean
  /** The server refused the classes read (403): the person isn't one who sees classes. */
  forbidden: boolean
  /** Reads again whichever of the three failed. */
  retry: () => void
  yearsLoading: boolean
  hasYear: boolean
}

/**
 * `ownClasses`: false skips what only the teacher's view reads: the person's own
 * staff record, and the courses (for the subject) when every classroom names its grade.
 */
export function usePhoneClasses({ ownClasses = true }: { ownClasses?: boolean } = {}): PhoneClasses {
  const { t, i18n } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const timeZone = getSchoolContext().resolvedSettings?.timezone
  const today = schoolToday(timeZone)
  const userId = useContext(ABACContext)?.user?.id

  const years = useCurrentAcademicYear(schoolId)
  const currentYear = years.data ?? undefined
  const yearId = currentYear?.yearId ?? ''
  const yearLabel = useYearLabel()(currentYear)
  const classrooms = useAllSchoolSections(schoolId, yearId || undefined)
  const needsCourses = ownClasses || (classrooms.sections as SectionWave1[]).some((s) => s.isActive && !s.gradeLevel)
  const courses = useAllSchoolCourses(schoolId, {}, needsCourses)
  // The list waits on the courses only for a classroom that can't name its own grade or subject.
  const waitsOnCourses = (classrooms.sections as SectionWave1[]).some((s) => s.isActive && (!s.gradeLevel || !s.courseName))
  const overview = useAttendanceOverview({ schoolId, academicYearId: yearId, date: today, enabled: !!yearId })
  const own = useQuery({ queryKey: staffKeys.own(userId ?? ''), queryFn: () => getOwnStaffId(userId!), enabled: ownClasses && !!userId, staleTime: Infinity, retry: false })
  const staffId = own.data ?? null
  // Offline with nothing read yet: the reads wait, and the list must not read as empty.
  const waiting = (q: { isPending: boolean; fetchStatus: string }) => q.isPending && q.fetchStatus === 'paused'

  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay()
  // A classroom saved with one period and no days meets on the school's days: read them only then.
  const onePeriod = (classrooms.sections as SectionWave1[]).some((s) => !s.meetings?.length && !!s.classPeriodId)
  const schoolDays = useSchoolDays(schoolId, onePeriod)
  const dayNumbers = useMemo(() => schoolDays.days.map((d) => DAY_IDS.indexOf(d)), [schoolDays.days])
  const day = overview.data && !overview.data.sectionCompletion?.unavailable ? overview.data : undefined
  const schoolDay = day?.isInstructionalDay !== false
  const mode = day?.effectiveMode

  const rows = useMemo<PhoneClassRow[]>(() => {
    const byCourse = new Map(courses.courses.map((c) => [c.courseId, c]))
    const marks = day ? new Map(day.sectionCompletion.sections.map((s) => [s.sectionId, s])) : null
    return (classrooms.sections as SectionWave1[])
      .filter((s) => s.isActive)
      .map((s) => {
        const course = byCourse.get(s.courseId ?? '')
        const courseGrades = sortGradeCodes(course?.gradeLevels ?? [])
        const grades = s.gradeLevel ? [s.gradeLevel] : courseGrades
        const meetings = (s.meetings ?? []).map((m) => ({ dayOfWeek: m.dayOfWeek, classPeriodId: m.classPeriodId }))
        const days = timetableDays(s, dayNumbers)
        const when = whenItMeets(days, weekday)
        const meetsToday = when.meetsToday && schoolDay
        const mark = marks?.get(s.sectionId)
        const teacherId = s.primaryTeacherId ?? ''
        return {
          id: s.sectionId,
          title: s.sectionName || `${s.courseName || s.courseCode || ''} ${s.sectionNumber}`.trim(),
          subject: s.courseName || course?.courseName || '',
          courseId: s.courseId,
          coTeacherIds: s.coTeacherIds,
          identifier: s.sectionNumber ?? '',
          grade: grades[0] ?? '',
          grades,
          teacher: s.primaryTeacherName ?? '',
          teacherId,
          students: s.currentEnrollment ?? 0,
          recorded: marks ? mark?.recordedCount ?? 0 : null,
          ...(mark?.presentCount !== undefined && { present: mark.presentCount }),
          meetsToday,
          due: schoolDay && (mark?.expected ?? when.meetsToday),
          register: s.keepsDailyRegister === true,
          mine: !!staffId && (teacherId === staffId || (s.coTeacherIds ?? []).includes(staffId)),
          room: s.roomNumber || s.locationRoomNumber || null,
          capacity: s.maxEnrollment ?? null,
          meetings,
          classPeriodId: s.classPeriodId,
          days,
        }
      })
  }, [classrooms.sections, courses.courses, day, staffId, weekday, schoolDay, dayNumbers])

  // Every grade the courses span, so a section in a course's later grade ranks with that grade.
  const grades = useMemo(() => sortGradeCodes([...new Set(rows.flatMap((r) => r.grades ?? [r.grade]).filter(Boolean))]), [rows])
  // A grade's names as the Curriculum labels show them, in English, in Nepali once its strings are loaded, and in the active language.
  const gradeNames = useMemo(() => {
    const nepali = i18n.hasResourceBundle('ne', 'academics') ? i18n.getFixedT('ne', 'academics') : null
    const translators = [t, englishText, ...(nepali ? [(key: string, o?: Record<string, unknown>) => String(nepali(key, o as never))] : [])]
    return (grade: string) => [...new Set(translators.map((tr) => gradeName(grade, tr)))].filter((name) => name !== grade)
  }, [t, i18n])
  const sections = useMemo(() => {
    const rank = new Map(grades.map((g, i) => [g, i]))
    return gradeSections(rows, (g) => rank.get(g) ?? Number.MAX_SAFE_INTEGER, gradeNames, mode)
  }, [rows, grades, gradeNames, mode])

  return {
    schoolId,
    yearId,
    yearLabel,
    today,
    weekday,
    timeZone,
    rows,
    sections,
    grades,
    dayKnown: !!day,
    schoolDay,
    mode,
    dayReadAt: day ? overview.dataUpdatedAt || null : null,
    byGrade: day?.todaySummary?.byGradeLevel,
    enrolled: day?.todaySummary?.totalStudents,
    staffId,
    staffLoading: own.isLoading,
    loading: years.isLoading || classrooms.isLoading || (waitsOnCourses && courses.isLoading),
    // A teacher's own staff record decides which classes are theirs, so its failure is a failed list too.
    error: years.isError || classrooms.isError || (waitsOnCourses && courses.isError && !courses.refused) || (ownClasses && own.isError) || waiting(years) || !!classrooms.paused || (waitsOnCourses && !!courses.paused) || (ownClasses && waiting(own)),
    forbidden: [years.error, classrooms.error].some((e) => readApiError(e).status === 403),
    retry: () => {
      if (years.isError || waiting(years)) void years.refetch()
      if (classrooms.isError) classrooms.retry()
      if (courses.isError) courses.retry()
      if (own.isError || (ownClasses && waiting(own))) void own.refetch()
    },
    yearsLoading: years.isLoading,
    hasYear: !!yearId,
  }
}
