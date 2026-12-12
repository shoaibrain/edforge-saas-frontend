import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SCHOOL_READ_STALE_MS, currentAcademicYearKey, useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { apiGet } from '@/lib/api'
import { useSettings } from '@/lib/shell-context'
import { useShiftProfile } from '@/hooks/useShiftProfile'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import { getCurrentAcademicYear } from '@/services/home.service'
import { gradeLabel } from '@/components/settings/school-wizard/school-wizard.labels'
import {
  buildGradeRows,
  checksFor,
  classroomsByGrade,
  ownGradeName,
  shiftsByGrade,
  totals,
  type CourseGrades,
  type SummaryClassroom,
} from './grades'
import { shiftOptions } from './shift-move'

export const classesKeys = {
  classrooms: (schoolId: string, yearId: string) => ['academics-setup', 'classes', 'classrooms', schoolId, yearId] as const,
  courses: (schoolId: string) => ['academics-setup', 'classes', 'courses', schoolId] as const,
}

/** GET /academics/sections/summary: the year's open classrooms with their students and class teacher. */
async function getYearClassrooms(schoolId: string, academicYearId: string): Promise<SummaryClassroom[]> {
  const res = await apiGet<{ items?: SummaryClassroom[] }>('/academics/sections/summary', { schoolId, academicYearId })
  return res.items ?? []
}

/** GET /academics/courses, every page: a classroom's grades are its course's. */
async function getCourseGrades(schoolId: string): Promise<CourseGrades[]> {
  const all: CourseGrades[] = []
  let cursor: string | undefined
  for (let i = 0; i < 20; i++) {
    const page = await apiGet<{ items: CourseGrades[]; hasMore?: boolean; lastEvaluatedKey?: string }>('/academics/courses', {
      schoolId,
      limit: 200,
      ...(cursor ? { cursor } : {}),
    })
    all.push(...page.items.map((c) => ({ courseId: c.courseId, gradeLevels: c.gradeLevels })))
    cursor = page.hasMore ? page.lastEvaluatedKey : undefined
    if (!cursor) break
  }
  return all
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
  const profile = useShiftProfile(schoolId, today)
  const bells = useBellSchedules(schoolId)

  const language = i18n.language
  const codes = useMemo(() => (grades.source === 'fallback' ? [] : grades.options.map((o) => o.value)), [grades.options, grades.source])
  const nameOf = useMemo(() => (code: string) => ownGradeName(grades.labels, code, language) ?? gradeLabel(t, code), [grades.labels, language, t])
  const rows = useMemo(() => {
    const byGrade = classrooms.data && courses.data ? classroomsByGrade(classrooms.data, courses.data) : null
    return buildGradeRows({ codes, nameOf, classrooms: byGrade, shifts: shiftsByGrade(profile.data) })
  }, [codes, nameOf, classrooms.data, courses.data, profile.data])
  const shifts = useMemo(() => shiftsByGrade(profile.data).shifts, [profile.data])
  const options = useMemo(() => shiftOptions(bells.data?.items ?? [], today), [bells.data, today])

  const reads = [year, ...(yearId ? [classrooms, courses] : []), profile]
  return {
    isLoading: grades.isLoading || reads.some((r) => r.isLoading),
    isError: reads.some((r) => r.isError),
    retry: () => reads.filter((r) => r.isError).forEach((r) => void r.refetch()),
    today,
    year: year.data ?? null,
    rows,
    checks: checksFor(rows),
    totals: totals(rows),
    shifts,
    shiftOptions: options,
    shiftOptionsLoading: bells.isLoading,
    enabled: codes,
    gradesFromRange: grades.source === 'gradeRange',
    labels: grades.labels,
    nameOf,
  }
}

export type ClassesData = ReturnType<typeof useClassesData>
