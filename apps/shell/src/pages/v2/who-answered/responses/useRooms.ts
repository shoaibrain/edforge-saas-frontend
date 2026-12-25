import { useQueries } from '@tanstack/react-query'
import type { GuardianFormResponseDto, SectionRosterResponseDto } from '@aibrains/shared-types'
import { apiGet } from '@edforge/api-client'
import { useSectionsSummary } from '@edforge/api-client/hooks'
import type { Room } from './model'

/**
 * The classrooms the form went to and who sits in each, which is where the
 * children's names come from. A teacher reads their own classrooms.
 */
export function useRooms(schoolId: string, form: GuardianFormResponseDto | undefined, mine: boolean) {
  const sections = useSectionsSummary(schoolId, { mine }, { canRead: !!form })
  const wanted = (sections.data?.items ?? [])
    .filter((s) => (form?.sectionIds?.length ? form.sectionIds.includes(s.sectionId) : form?.gradeLevels?.length ? !!s.gradeLevel && form.gradeLevels.includes(s.gradeLevel) : true))
    // Homerooms first, so a child is listed under their classroom and not under a subject.
    .sort((a, b) => Number(!!a.courseName) - Number(!!b.courseName) || (a.sectionName ?? '').localeCompare(b.sectionName ?? '', undefined, { numeric: true }))
    .map((s) => ({ sectionId: s.sectionId, name: s.sectionName ?? s.courseName ?? 'Classroom' }))
  const rosters = useQueries({
    queries: wanted.map((s) => ({
      queryKey: ['sections', 'record', schoolId, s.sectionId, 'roster:', null],
      queryFn: () => apiGet<SectionRosterResponseDto>(`/academics/sections/${encodeURIComponent(s.sectionId)}/students`, { schoolId }),
      staleTime: 60_000,
    })),
  })
  const failed = sections.state === 'failed' || sections.state === 'refused' || rosters.some((r) => r.isError && !r.data)
  const loading = sections.state === 'loading' || rosters.some((r) => r.isPending)
  const rooms: Room[] = wanted.map((s, i) => ({
    ...s,
    students: (rosters[i]?.data?.students ?? []).map((p) => ({ studentId: p.studentId, name: p.studentName ?? 'Student' })),
  }))
  return {
    rooms,
    failed,
    loading: !failed && loading,
    retry: () => {
      sections.refetch()
      rosters.forEach((r) => void r.refetch())
    },
  }
}
