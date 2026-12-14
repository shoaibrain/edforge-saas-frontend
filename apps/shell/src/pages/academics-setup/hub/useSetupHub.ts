import { useQuery } from '@tanstack/react-query'
import { SCHOOL_READ_STALE_MS, currentAcademicYearKey, useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { schoolToday } from '@edforge/date-utils'
import { useSettings } from '@/lib/shell-context'
import { homeKeys, useYearClassroomCount } from '@/hooks/useHomeData'
import { useLocations } from '@/hooks/useLocations'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import { useShiftProfile } from '@/hooks/useShiftProfile'
import { useSetupAttention } from '@/hooks/useSetupAttention'
import { getAcademicsOverview, getCurrentAcademicYear } from '@/services/home.service'
import { setupStatus } from './status'

/** Every figure the hub shows comes from these reads; one it cannot read is left out. */
export function useSetupHub(schoolId: string, canCheck = true) {
  const today = schoolToday(useSettings().timezone)
  const year = useQuery({
    queryKey: currentAcademicYearKey(schoolId),
    queryFn: () => getCurrentAcademicYear(schoolId),
    staleTime: SCHOOL_READ_STALE_MS,
    refetchOnWindowFocus: false,
  })
  const yearId = year.data?.yearId
  const grades = useSchoolEnabledGradeOptions(schoolId)
  const overview = useQuery({
    queryKey: homeKeys.overview(schoolId, yearId ?? '', today),
    queryFn: () => getAcademicsOverview(schoolId, yearId!, today),
    enabled: !!yearId,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const profile = useShiftProfile(schoolId, today)
  // Not in `reads`: without it the step falls back to today's profile.
  const bells = useBellSchedules(schoolId)
  const liveBells = (bells.data?.items ?? []).filter(
    (b) =>
      b.isActive !== false &&
      (b.dayType ?? 'regular') === 'regular' &&
      (!b.effectiveDate || b.effectiveDate.slice(0, 10) <= today) &&
      (!b.endDate || b.endDate.slice(0, 10) >= today),
  )
  const locations = useLocations(schoolId)
  // Not in `reads`: the hub shows its steps even when the problem check cannot answer.
  const attention = useSetupAttention(schoolId, canCheck)

  // The overview counts closed classes too; Today counts the open ones, so the hub does as well.
  const openClassrooms = useYearClassroomCount(schoolId, yearId)
  const reads = [year, overview, profile, locations]
  const enabledGrades = grades.source === 'enabledGradeLevels' ? grades.options.map((o) => o.value) : []
  const classrooms = yearId ? (openClassrooms ?? overview.data?.activeSectionsCount ?? null) : 0
  const rooms = locations.data?.items.length ?? 0
  const roomCount = locations.data ? (locations.data.total ?? (locations.data.hasMore ? null : rooms)) : null

  return {
    isLoading: grades.isLoading || reads.some((r) => r.isLoading),
    isError: reads.some((r) => r.isError),
    retry: () => reads.filter((r) => r.isError).forEach((r) => void r.refetch()),
    year: year.data ?? null,
    status: setupStatus({ hasCurrentYear: !!year.data, enabledGrades, classrooms, profile: profile.data ?? null, liveBells, rooms, problems: attention.data?.items.map((i) => i.kind) ?? [] }),
    attention: attention.data ?? null,
    counts: {
      grades: enabledGrades.length,
      classrooms: yearId ? (openClassrooms ?? overview.data?.activeSectionsCount ?? null) : null,
      bell: profile.data?.bell?.name ?? liveBells.find((b) => !b.gradeLevels?.length)?.bellScheduleName ?? null,
      shifts: profile.data?.gradeBells?.length || liveBells.filter((b) => b.gradeLevels?.length).length,
      rooms: roomCount,
    },
  }
}

export type SetupHubData = ReturnType<typeof useSetupHub>
