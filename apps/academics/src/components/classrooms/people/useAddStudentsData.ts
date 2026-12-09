import { useMemo } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import { useAllSchoolSections, useEligibleStudents, useSectionRoster } from '../../../hooks/useSections'
import { candidatesFrom, type Candidate } from '../../../lib/add-students'
import { classroomTitle } from '../../../lib/classroom-title'

export interface AddStudentsData {
  candidates: Candidate[]
  courseGrades: string[]
  /** Students in this classroom now. */
  hereCount: number
  periodName: (periodId: string | undefined) => string
  /** The classroom a sectionId names, for refusals. */
  classroomName: (sectionId: string) => string | undefined
  isLoading: boolean
  isError: boolean
  refetch: () => void
}

export function useAddStudentsData(section: SectionResponseDto, schoolId: string): AddStudentsData {
  const eligible = useEligibleStudents(section.sectionId, schoolId)
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const { sections, isLoading: sectionsLoading } = useAllSchoolSections(schoolId, section.academicYearId)
  const periods = useSchoolClassPeriods(schoolId)

  const byId = useMemo(() => new Map(sections.map((s) => [s.sectionId, s])), [sections])
  const candidates = useMemo(
    () =>
      candidatesFrom(eligible.data?.items ?? [], (id) => {
        const s = byId.get(id)
        return s ? { label: classroomTitle(s), teacherName: s.primaryTeacherName } : undefined
      }),
    [eligible.data, byId],
  )
  const periodNames = useMemo(
    () => new Map((periods.data?.items ?? []).map((p) => [p.periodId, p.classPeriodName])),
    [periods.data],
  )

  return {
    candidates,
    courseGrades: eligible.data?.courseGrades ?? [],
    hereCount: roster.data?.students?.length ?? section.currentEnrollment ?? 0,
    periodName: (id) => (id ? periodNames.get(id) ?? '' : ''),
    classroomName: (id) => {
      const s = byId.get(id)
      return s ? classroomTitle(s) : undefined
    },
    isLoading: eligible.isLoading || roster.isLoading || sectionsLoading,
    isError: eligible.isError,
    refetch: () => void eligible.refetch(),
  }
}
