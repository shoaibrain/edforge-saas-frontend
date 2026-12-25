import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SCHOOL_READ_STALE_MS, currentAcademicYearKey, useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { addIsoDays, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useSettings } from '@/lib/shell-context'
import { useShiftProfile } from '@/hooks/useShiftProfile'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import { getCurrentAcademicYear } from '@/services/home.service'
import { getCalendarDates } from '@/services/calendar.service'
import { calendarKeys } from '@/hooks/useCalendar'
import { gradeLabel } from '@/components/settings/school-wizard/school-wizard.labels'
import { ownGradeName } from '../classes/grades'
import { columnsFromProfile, kindOf, shiftCards, specialDays } from './day'

const LOOK_AHEAD_DAYS = 45

/** The first school day after `date` in the current year, within the next weeks; null when none is found. */
function useNextSchoolDay(schoolId: string, date: string, enabled: boolean) {
  const year = useQuery({
    queryKey: currentAcademicYearKey(schoolId),
    queryFn: () => getCurrentAcademicYear(schoolId),
    staleTime: SCHOOL_READ_STALE_MS,
    refetchOnWindowFocus: false,
    enabled,
  })
  const yearId = year.data?.yearId
  const from = addIsoDays(date, 1)
  const to = addIsoDays(date, LOOK_AHEAD_DAYS)
  const dates = useQuery({
    queryKey: calendarKeys.dateList(schoolId, { nextSchoolDay: from, academicYearId: yearId }),
    queryFn: () => getCalendarDates(schoolId, { academicYearId: yearId!, startDate: from, endDate: to, isInstructionalDay: true, limit: 60 }),
    enabled: enabled && !!yearId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  return useMemo(() => {
    const days = (dates.data?.items ?? []).map((d) => d.date.slice(0, 10)).filter((d) => d > date && d <= to)
    return days.length > 0 ? days.sort()[0]! : null
  }, [dates.data, date, to])
}

export function useDayData(schoolId: string) {
  const { t, i18n } = useTranslation('settings')
  const today = schoolToday(useSettings().timezone)
  const profile = useShiftProfile(schoolId, today)
  const bells = useBellSchedules(schoolId)
  const grades = useSchoolEnabledGradeOptions(schoolId)
  const closed = !!profile.data && !profile.data.bell && !(profile.data.gradeBells?.length ?? 0)
  const nextSchoolDay = useNextSchoolDay(schoolId, today, closed)

  const language = i18n.language
  const enabled = useMemo(() => grades.options.map((o) => o.value), [grades.options])
  const nameOf = useMemo(() => (code: string) => ownGradeName(grades.labels, code, language) ?? gradeLabel(t, code), [grades.labels, language, t])
  const items = useMemo(() => bells.data?.items ?? [], [bells.data])
  const columns = useMemo(() => columnsFromProfile(profile.data, enabled, items.find((b) => b.isDefault)?.bellScheduleId ?? null), [profile.data, enabled, items])
  const cards = useMemo(() => shiftCards(items, today), [items, today])
  const special = useMemo(() => specialDays(items, today), [items, today])

  const reads = [profile, bells]
  return {
    isLoading: reads.some((r) => r.isLoading),
    // The shift form offers the school's grades and saves what is picked: not from a stand-in list.
    isError: grades.isError || reads.some((r) => r.isError),
    retry: () => {
      if (grades.isError) grades.retry()
      reads.filter((r) => r.isError).forEach((r) => void r.refetch())
    },
    today,
    profile: profile.data ?? null,
    /** The date has no calendar row (the shift profile answered 404). */
    notInYear: profile.isSuccess && profile.data === null,
    todayKind: kindOf(profile.data),
    columns,
    bells: items,
    cards,
    special,
    nextSchoolDay,
    nameOf,
    enabled,
  }
}

export type DayData = ReturnType<typeof useDayData>
