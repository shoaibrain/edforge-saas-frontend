import { useMemo } from 'react'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useClassworkItems } from '../../../hooks/useClasswork'
import { useSectionRoster } from '../../../hooks/useSections'
import { useGradingPolicies, useSectionGrades } from '../../../hooks/useGrades'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../hooks'
import { periodId, pickTerm, sortPeriods, type ProgressPeriod } from '../../../lib/progress'
import { defaultPolicy } from '../../../lib/school/policy'
import { markProgress, type MarkProgress, type StreamItem, type StreamTopic } from '../../../lib/classwork'
import { schoolToday } from '@edforge/date-utils'

export interface CategoryOption {
  id: string
  name: string
  weight: number | null
  purpose: 'formative' | 'summative' | null
}

export function useClassworkData(section: SectionResponseDto, schoolId: string) {
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const calendar = regional?.calendarSystem ?? 'gregorian'

  const classwork = useClassworkItems(section.sectionId, schoolId)
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const grades = useSectionGrades(section.sectionId, { schoolId }, !!schoolId)
  const policies = useGradingPolicies(schoolId)
  const year = useCurrentAcademicYear(schoolId)
  const yearId = year.data?.yearId ?? ''
  const periods = useGradingPeriods(schoolId, yearId, !!yearId)

  const items = useMemo(() => (classwork.data?.items ?? []) as StreamItem[], [classwork.data])
  const topics = useMemo(() => (classwork.data?.topics ?? []) as StreamTopic[], [classwork.data])
  const rosterIds = useMemo(() => new Set((roster.data?.students ?? []).map((s) => s.studentId)), [roster.data])
  const progress = useMemo(() => {
    const map = new Map<string, MarkProgress>()
    for (const i of items) map.set(i.itemId, markProgress(i.itemId, grades.data?.grades ?? [], rosterIds))
    return map
  }, [items, grades.data, rosterIds])

  const policy = useMemo(() => defaultPolicy(policies.data ?? []), [policies.data])
  const categories = useMemo<CategoryOption[]>(
    () =>
      (policy?.categoryWeights ?? []).map((c) => ({
        id: c.categoryId,
        name: c.categoryName,
        weight: typeof c.weight === 'number' ? c.weight : null,
        purpose: c.defaultAssessmentCategory ?? null,
      })),
    [policy],
  )

  const sorted = useMemo(() => sortPeriods((periods.data ?? []) as ProgressPeriod[]), [periods.data])
  const termId = sorted.length > 0 ? pickTerm(sorted, today) : yearId || null
  const term = sorted.find((p) => periodId(p) === termId) ?? null

  return {
    today,
    calendar,
    timeZone: regional?.timezone ?? null,
    items,
    topics,
    progress,
    rosterIds,
    roster: roster.data?.students ?? [],
    categories,
    termId,
    termName: term?.name ?? null,
    yearId,
    isLoading: classwork.isLoading,
    isError: classwork.isError,
    refetch: classwork.refetch,
  }
}

export type ClassworkData = ReturnType<typeof useClassworkData>
