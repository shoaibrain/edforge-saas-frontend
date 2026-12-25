import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SCHOOL_READ_STALE_MS, currentAcademicYearKey, useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { apiGet } from '@/lib/api'
import { useSettings } from '@/lib/shell-context'
import { useShiftsByGrade } from '@/lib/scheduling/shifts'
import { getCourseGrades } from '@/lib/school/course-grades'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import { getCurrentAcademicYear, getEnrollmentSummary } from '@/services/home.service'
import { gradeLabel } from '@/components/settings/school-wizard/school-wizard.labels'
import {
  buildGradeRows,
  checksFor,
  classroomsByGrade,
  ownGradeName,
  totals,
  type SummaryClassroom,
} from './grades'
import { shiftOptions } from './shift-move'

const classesKeys = {
  classrooms: (schoolId: string, yearId: string) => ['academics-setup', 'classes', 'classrooms', schoolId, yearId] as const,
  courses: (schoolId: string) => ['academics-setup', 'classes', 'courses', schoolId] as const,
}

/** GET /academics/sections/summary: the year's open classrooms with their students and class teacher. */
async function getYearClassrooms(schoolId: string, academicYearId: string): Promise<SummaryClassroom[]> {
  const res = await apiGet<{ items?: SummaryClassroom[] }>('/academics/sections/summary', { schoolId, academicYearId })
  return res.items ?? []
}

export function useClassesData(schoolId: string) {
  const { t, i18n } = useTranslation('settings')
  const today = schoolToday(useSettings().timezone)
  const year = useQuery({
    queryKey: currentAcademicYearKey(schoolId),
    queryFn: () => getCurrentAcademicYear(schoolId),
    staleTime: SCHOOL_READ_STALE_MS,
    refetchOnWindowFocus: false,
  })
  const yearId = year.data?.yearId ?? null
  const grades = useSchoolEnabledGradeOptions(schoolId)
  const classrooms = useQuery({
    queryKey: classesKeys.classrooms(schoolId, yearId ?? ''),
    queryFn: () => getYearClassrooms(schoolId, yearId!),
    enabled: !!yearId,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const courses = useQuery({
    queryKey: classesKeys.courses(schoolId),
    queryFn: () => getCourseGrades(schoolId),
    enabled: !!yearId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  // Students per grade, each counted once: the same server count as the Students page (#1069).
  const enrolment = useQuery({
    queryKey: ['academics-setup', 'classes', 'enrolment', schoolId, yearId ?? ''],
    queryFn: () => getEnrollmentSummary(schoolId, yearId!),
    enabled: !!yearId,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const shiftMap = useShiftsByGrade(schoolId).data
  const bells = useBellSchedules(schoolId)

  const language = i18n.language
  const codes = useMemo(() => (grades.source === 'fallback' ? [] : grades.options.map((o) => o.value)), [grades.options, grades.source])
  const nameOf = useMemo(() => (code: string) => ownGradeName(grades.labels, code, language) ?? gradeLabel(t, code), [grades.labels, language, t])
  const rows = useMemo(() => {
    const byGrade = classrooms.data && courses.data ? classroomsByGrade(classrooms.data, courses.data, nameOf) : null
    return buildGradeRows({ codes, nameOf, classrooms: byGrade, shifts: shiftMap, enrolled: enrolment.data?.byGradeLevel ?? null })
  }, [codes, nameOf, classrooms.data, courses.data, shiftMap, enrolment.data])
  const options = useMemo(() => shiftOptions(bells.data?.items ?? [], today), [bells.data, today])

  const reads = [year, ...(yearId ? [classrooms, courses] : []), bells]
  return {
    isLoading: grades.isLoading || reads.some((r) => r.isLoading) || (!!yearId && enrolment.isLoading),
    // A save replaces the whole grade list and its names, so a school record not read blocks the page.
    isError: grades.isError || reads.some((r) => r.isError),
    retry: () => {
      if (grades.isError) grades.retry()
      reads.filter((r) => r.isError).forEach((r) => void r.refetch())
    },
    today,
    year: year.data ?? null,
    rows,
    checks: checksFor(rows),
    totals: totals(rows, enrolment.data?.totalEnrolled ?? null),
    shifts: shiftMap.shifts,
    shiftOptions: options,
    shiftOptionsLoading: bells.isLoading,
    enabled: codes,
    gradesFromRange: grades.source === 'gradeRange',
    labels: grades.labels,
    nameOf,
  }
}

export type ClassesData = ReturnType<typeof useClassesData>
