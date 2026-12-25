import { useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useSchoolSettings, useSchoolToday, addIsoDays } from '@edforge/date-utils'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../../hooks'
import { useAttendancePolicy } from '../../../../hooks/useAttendance'
import { useBulkSectionGrades } from '../../../../hooks/useGrades'
import { useSectionRoster } from '../../../../hooks/useSections'
import { sectionAttendanceKeys } from '../../../../hooks/useSectionAttendance'
import { apiGet } from '../../../../lib/api'
import { getCalendarDays } from '../../../../services/academics.service'
import { periodId, pickTerm, sortPeriods, type ProgressPeriod } from '../../../../lib/progress'
import { DEFAULT_THRESHOLDS } from '../../../../lib/people-insights'
import type { CountingPolicy } from '../../../../lib/school/attendance'
import { useClassGroup } from '../useClassGroup'
import { subjectTests, windows, type DayMarks } from './classProgress'

/** The most days one register read covers. */
const RANGE_DAYS = 62
const LATE_DAYS = 30

/** The classroom's register over at most 62 days, one entry per date that has any mark. */
const readRegister = (sectionId: string, schoolId: string, from: string, to: string, signal: AbortSignal) =>
  apiGet<{ dates: DayMarks[] }>('/academics/section-attendance', { sectionId, schoolId, from, to }, { signal })

export function useClassProgress(section: SectionResponseDto, schoolId: string) {
  const today = useSchoolToday()
  const year = useCurrentAcademicYear(schoolId)
  const yearId = year.data?.yearId ?? ''
  const periods = useGradingPeriods(schoolId, yearId, !!yearId)
  const term = useMemo(() => {
    const sorted = sortPeriods((periods.data ?? []) as ProgressPeriod[])
    const id = pickTerm(sorted, today)
    return sorted.find((p) => periodId(p) === id) ?? null
  }, [periods.data, today])
  const from = term?.startDate.slice(0, 10) ?? ''
  const to = term ? (term.endDate.slice(0, 10) < today ? term.endDate.slice(0, 10) : today) : ''

  const register = useQueries({
    queries: (from && from <= to ? windows(from, to, RANGE_DAYS) : []).map((w) => ({
      queryKey: [...sectionAttendanceKeys.all, 'range', section.sectionId, schoolId, w.from, w.to],
      queryFn: ({ signal }: { signal: AbortSignal }) => readRegister(section.sectionId, schoolId, w.from, w.to, signal),
      enabled: !!schoolId,
      staleTime: 60 * 1000,
    })),
    combine: (results) => ({
      loading: results.some((r) => r.isLoading),
      failed: results.some((r) => r.isError),
      readAt: Math.max(0, ...results.map((r) => r.dataUpdatedAt)),
      days: results.flatMap((r) => r.data?.dates ?? []),
      refetch: () => results.forEach((r) => void r.refetch()),
    }),
  })
  const calendar = useQuery({
    queryKey: ['calendar-dates', schoolId, 'range', from, to],
    queryFn: () => getCalendarDays(schoolId, from, to),
    enabled: !!schoolId && !!from && from <= to,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const policy = useAttendancePolicy(schoolId)

  const group = useClassGroup(section)
  const gradebooks = useBulkSectionGrades(group.ids, { schoolId, termId: term ? periodId(term) : undefined }, !!term)
  const read = gradebooks.map((q) => q.dataUpdatedAt).join(',')
  const subjects = useMemo(
    () =>
      group.ids
        .map((id, i) => subjectTests(group.rows.find((r) => r.id === id)?.subject || section.courseName || section.sectionName || '', gradebooks[i]?.data?.grades ?? []))
        .filter((s) => s.tests.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [read, group.ids.join(','), group.rows.length],
  )

  return {
    calendarSystem: useSchoolSettings()?.calendarSystem ?? 'gregorian',
    today,
    from,
    to,
    lateSince: addIsoDays(today, -LATE_DAYS),
    days: register.days,
    readAt: register.readAt,
    calendar: calendar.data ?? [],
    students: roster.data?.students ?? [],
    subjects,
    name: group.shortName ?? group.name,
    countingPolicy: (policy.data?.countingPolicy ?? {}) as CountingPolicy,
    linePct: policy.data?.countingPolicy?.atRiskThresholdPct ?? DEFAULT_THRESHOLDS.atRiskPct,
    loading: year.isLoading || periods.isLoading || register.loading || roster.isLoading || calendar.isLoading,
    failed: year.isError || periods.isError || register.failed || roster.isError,
    retry: () => {
      void year.refetch()
      void periods.refetch()
      void roster.refetch()
      register.refetch()
    },
  }
}
