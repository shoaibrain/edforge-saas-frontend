/**
 * Which class each student is in: a report card carries a grade and no class,
 * so the class comes from the homeroom rosters. All or nothing, because a
 * half-read list would put students under the wrong heading.
 */
import { useMemo } from 'react'
import { useAllSchoolSections, useBulkSectionRosters } from './useSections'

export interface CardClass {
  sectionId: string
  name: string
}

export function useCardClasses(schoolId: string, yearId: string | undefined, enabled: boolean) {
  const sections = useAllSchoolSections(schoolId, enabled ? yearId : undefined)
  const homerooms = useMemo(() => (enabled ? sections.sections.filter((s) => s.keepsDailyRegister) : []), [enabled, sections.sections])
  const rosters = useBulkSectionRosters(homerooms.map((s) => s.sectionId), schoolId)
  const stamp = rosters.map((r) => r.dataUpdatedAt).join(',')
  const byStudent = useMemo(() => {
    const m = new Map<string, CardClass>()
    rosters.forEach((r, i) => {
      const s = homerooms[i]
      if (s) for (const st of r.data?.students ?? []) m.set(st.studentId, { sectionId: s.sectionId, name: s.sectionName ?? s.sectionNumber ?? '' })
    })
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useQueries hands back a new array on every render; the rosters change only when one is read again
  }, [stamp, homerooms])
  return {
    byStudent,
    loading: enabled && (sections.isLoading || rosters.some((r) => r.isLoading)),
    failed: enabled && (sections.isError || rosters.some((r) => r.isError)),
    reload: () => {
      sections.retry()
      for (const r of rosters) if (r.isError) void r.refetch()
    },
  }
}
