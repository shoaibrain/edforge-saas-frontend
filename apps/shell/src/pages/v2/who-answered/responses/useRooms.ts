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
  const items = sections.data?.items ?? []
  // Homerooms are the classes that are not a course's lessons, so a child is listed under their classroom.
  const own = items.filter((s) => !s.courseId)
  // A teacher also reads the classes they teach a subject to, each once, under the classroom where they have it.
  const taught = mine ? items.filter((s) => s.courseId && !own.some((h) => h.sectionName === s.sectionName)) : []
  const listed = own.length || taught.length ? [...own, ...taught.filter((s, i) => taught.findIndex((t) => t.sectionName === s.sectionName) === i)] : items
  const wanted = listed
    .filter((s) => (form?.sectionIds?.length ? form.sectionIds.includes(s.sectionId) : form?.gradeLevels?.length ? !!s.gradeLevel && form.gradeLevels.includes(s.gradeLevel) : true))
    .map((s) => ({ sectionId: s.sectionId, name: (s.sectionName ?? s.courseName ?? 'Classroom').replace(/^Grade /, '') }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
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
    students: (rosters[i]?.data?.students ?? []).map((p) => ({ studentId: p.studentId, name: p.studentName ?? 'Student', number: p.studentNumber })),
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
