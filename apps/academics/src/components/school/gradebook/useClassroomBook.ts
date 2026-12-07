/**
 * One classroom's roster and term grades for the Gradebook quick panel, read
 * when the panel opens. The table itself comes from the sections summary, so
 * no classroom is read one by one at load. Shares its cache keys with the
 * classroom page and the Insights view.
 */
import { useMemo } from 'react'
import { useSectionRoster } from '../../../hooks/useSections'
import { useSectionGrades } from '../../../hooks/useGrades'
import type { ClassroomBook } from '../classrooms/useClassroomsData'

export function useClassroomBook(sectionId: string | null, schoolId: string, termId: string | null, enabled: boolean): ClassroomBook | null {
  const on = enabled && !!sectionId && !!termId
  const roster = useSectionRoster({ sectionId: sectionId ?? '', schoolId, enabled: on })
  const grades = useSectionGrades(sectionId ?? '', { schoolId, termId: termId ?? undefined }, on)
  return useMemo(
    () => (on && roster.data && grades.data ? { roster: roster.data.students ?? [], grades: grades.data.grades ?? [] } : null),
    [on, roster.data, grades.data],
  )
}
