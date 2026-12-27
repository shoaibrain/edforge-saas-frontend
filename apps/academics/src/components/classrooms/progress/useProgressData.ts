import { useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useSectionRoster } from '../../../hooks/useSections'
import { useGradingPolicies, useSectionGrades } from '../../../hooks/useGrades'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../hooks'
import { useClassworkItems } from '../../../hooks/useClasswork'
import { sectionAttendanceKeys } from '../../../hooks/useSectionAttendance'
import { getCalendarDays, getSectionAttendanceByDate } from '../../../services/academics.service'
import { isCurrentTerm,
  buildColumns,
  buildMarkRows,
  buildRegisterDays,
  classRate,
  lastSchoolDays,
  periodId,
  pickTerm,
  registerCodes,
  sortPeriods,
  summarizeMarks,
  type ProgressPeriod,
  type RegisterRecord,
} from '../../../lib/progress'
import { useWeekend } from '../../../hooks/useSchoolDays'
import { addIsoDays, schoolToday } from '@edforge/date-utils'
import { perClassroomGate } from '@edforge/api-client/request-gate'
import { usePeopleData } from '../people/usePeopleData'
import type { CountingPolicy } from '../../../lib/school/attendance'

const REGISTER_DAYS = 10

export interface PolicyCategory {
  id: string
  name: string
  weight: number | null
  /** The purpose new assessments in this category take by default. */
  purpose: 'formative' | 'summative' | null
}

export interface GradableItem {
  itemId: string
  title: string
  possible: number
  categoryId?: string
  purpose?: 'formative' | 'summative'
  dueDate?: string
}

export interface ProgressDataOptions {
  /**
   * The step open on the Progress page (?mode=). A step owns the screen, so
   * the register stays quiet while one is open, and the attendance step,
   * which reads its own roster and day, needs none of the marks either
   * (#717 C10).
   */
  step?: string
}

export function useProgressData(section: SectionResponseDto, schoolId: string, termParam: string | undefined, { step }: ProgressDataOptions = {}) {
  const marksOn = step !== 'attendance'
  const registerOn = !step
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const calendarSystem = regional?.calendarSystem ?? 'gregorian'

  const people = usePeopleData(section, schoolId, { enabled: marksOn })
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const year = useCurrentAcademicYear(schoolId)
  const yearId = year.data?.yearId ?? ''
  const periodsQuery = useGradingPeriods(schoolId, yearId, !!yearId)
  const periods = useMemo(
    () => sortPeriods((periodsQuery.data ?? []) as ProgressPeriod[]).map((p) => ({ ...p, isCurrent: isCurrentTerm(p, today) })),
    [periodsQuery.data, today],
  )

  const periodsReady = !yearId || periodsQuery.isFetched
  const termId = useMemo(() => {
    if (!periodsReady) return null
    if (periods.length === 0) return yearId || null
    if (termParam && periods.some((p) => periodId(p) === termParam)) return termParam
    return pickTerm(periods, today)
  }, [periodsReady, periods, termParam, today, yearId])
  const term = periods.find((p) => periodId(p) === termId) ?? null

  const gradebook = useSectionGrades(section.sectionId, { schoolId, termId: termId ?? undefined }, marksOn && !!schoolId && !!termId)
  const policies = useGradingPolicies(schoolId)
  const classwork = useClassworkItems(section.sectionId, schoolId, marksOn)

  const policy = useMemo(() => policies.data?.find((p) => p.isDefault) ?? policies.data?.[0] ?? null, [policies.data])
  const categories = useMemo<PolicyCategory[]>(
    () =>
      (policy?.categoryWeights ?? []).map((c) => ({
        id: c.categoryId,
        name: c.categoryName,
        weight: typeof c.weight === 'number' ? c.weight : null,
        purpose: c.defaultAssessmentCategory ?? null,
      })),
    [policy],
  )

  const classworkIds = useMemo(() => new Set((classwork.data?.items ?? []).map((i) => i.itemId)), [classwork.data])
  const gradable = useMemo<GradableItem[]>(
    () =>
      (classwork.data?.items ?? [])
        .filter((i) => (i.type === 'assignment' || i.type === 'quiz') && (i.possiblePoints ?? 0) > 0)
        .map((i) => ({
          itemId: i.itemId,
          title: i.title,
          possible: i.possiblePoints ?? 0,
          categoryId: i.categoryId,
          purpose: i.assessmentCategory === 'formative' || i.assessmentCategory === 'summative' ? i.assessmentCategory : undefined,
          dueDate: i.dueDate,
        })),
    [classwork.data],
  )
  const grades = useMemo(() => gradebook.data?.grades ?? [], [gradebook.data])
  const columns = useMemo(() => buildColumns(grades, classworkIds), [grades, classworkIds])
  const students = useMemo(() => roster.data?.students ?? [], [roster.data])
  const markRows = useMemo(
    () => buildMarkRows({ roster: students, grades, columns, passMark: people.thresholds.passMark }),
    [students, grades, columns, people.thresholds.passMark],
  )
  const marks = useMemo(() => summarizeMarks(markRows, columns), [markRows, columns])

  const from = addIsoDays(today, -30)
  const calendar = useQuery({
    queryKey: ['calendar-dates', schoolId, 'range', from, today],
    queryFn: () => getCalendarDays(schoolId, from, today),
    enabled: registerOn && !!schoolId,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  const week = useWeekend(schoolId, registerOn && !calendar.isLoading && !calendar.data?.length)
  const weekend = week.weekend.join()
  const days = useMemo(
    () => (calendar.isLoading || week.isLoading ? [] : lastSchoolDays(today, calendar.data ?? null, REGISTER_DAYS, weekend.split(',').map(Number))),
    [calendar.isLoading, week.isLoading, calendar.data, today, weekend],
  )
  // NET-6 (#752): a classroom with nobody on its roster has no register to read: one read per day was 6–7 requests for nothing.
  const emptyRoster = roster.isSuccess && students.length === 0
  const dayQueries = useQueries({
    queries: days.map((date) => ({
      queryKey: sectionAttendanceKeys.records(section.sectionId, schoolId, date),
      queryFn: ({ signal }: { signal: AbortSignal }) => perClassroomGate(async () => (await getSectionAttendanceByDate(section.sectionId, schoolId, date)).items, signal),
      enabled: registerOn && !!schoolId && !emptyRoster,
      staleTime: 30 * 1000,
    })),
  })
  const daysLoaded = dayQueries.map((q) => q.dataUpdatedAt).join(',')
  const recordsByDay = useMemo(() => {
    const out: Record<string, RegisterRecord[] | undefined> = {}
    days.forEach((d, i) => {
      out[d] = dayQueries[i]?.data as RegisterRecord[] | undefined
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, daysLoaded])
  const registerDays = useMemo(
    () => buildRegisterDays(days, recordsByDay, today, people.thresholds.atRiskPct, people.countingPolicy as CountingPolicy),
    [days, recordsByDay, today, people.thresholds.atRiskPct, people.countingPolicy],
  )
  const codes = useMemo(
    () => registerCodes(students.map((s) => s.studentId), days, recordsByDay),
    [students, days, recordsByDay],
  )

  const rate30 = useMemo(
    () => classRate(people.rows.filter((r) => r.attendance && r.attendance.totalDays > 0).map((r) => r.attendance!.rate)),
    [people.rows],
  )

  return {
    today,
    calendarSystem,
    people,
    yearId,
    hasYear: !!yearId,
    yearLoading: year.isLoading,
    periods,
    term,
    termId,
    columns,
    markRows,
    marks,
    categories,
    gradable,
    policy,
    gradesLoading: gradebook.isLoading || year.isLoading || !periodsReady,
    registerDays,
    codes,
    daysLoading: calendar.isLoading || dayQueries.some((q) => q.isLoading),
    calendarMissing: !calendar.isLoading && (calendar.data ?? []).length === 0,
    rate30,
    roster: students,
  }
}

export type ProgressData = ReturnType<typeof useProgressData>
