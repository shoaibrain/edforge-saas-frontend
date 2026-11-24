/**
 * useStudentClasswork — Shell-local hook for aggregated classwork
 *
 * Fetches classwork across multiple sections and merges by due date.
 * Uses useQueries for parallel fetching.
 * Follows the portal hook pattern from usePortalStudentGrades.ts.
 */

import { useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { ClassworkItemResponseDto, SectionClassworkResponseDto } from '@aibrains/shared-types'
import { apiGet, type ExtraConfig } from '../lib/api'
import { usePortalRequest } from '../lib/portal-role'

export const portalClassworkKeys = {
  all: ['portal-classwork'] as const,
  section: (schoolId: string, sectionId: string) =>
    [...portalClassworkKeys.all, 'section', schoolId, sectionId] as const,
}

export interface ClassworkItem {
  id: string
  sectionId: string
  sectionName?: string
  courseId?: string
  courseName?: string
  title: string
  description?: string
  type: string
  dueDate?: string
  status?: string
  pointsPossible?: number
  createdAt: string
}

function toPortalItem(item: ClassworkItemResponseDto): ClassworkItem {
  return {
    id: item.itemId,
    sectionId: item.sectionId,
    title: item.title,
    description: item.description,
    type: item.type,
    dueDate: item.dueDate,
    status: item.status,
    pointsPossible: item.possiblePoints,
    createdAt: item.createdAt,
  }
}

export async function fetchSectionClasswork(
  sectionId: string,
  schoolId: string,
  request?: ExtraConfig,
): Promise<ClassworkItem[]> {
  const res = await apiGet<SectionClassworkResponseDto>('/academics/classwork', { sectionId, schoolId }, request)
  return (res?.items ?? []).filter((item) => item.status === 'published').map(toPortalItem)
}

export function useStudentClasswork(sectionIds: string[], schoolId: string | undefined) {
  const request = usePortalRequest()
  const queries = useQueries({
    queries: sectionIds.map((sectionId) => ({
      queryKey: portalClassworkKeys.section(schoolId ?? '', sectionId),
      queryFn: () => fetchSectionClasswork(sectionId, schoolId as string, request),
      staleTime: 5 * 60 * 1000,
      enabled: !!sectionId && !!schoolId,
    })),
  })

  const isLoading = queries.some((q) => q.isLoading)
  const isError = queries.some((q) => q.isError)

  const items = useMemo(() => {
    const all: ClassworkItem[] = []
    for (const q of queries) {
      if (q.data) {
        all.push(...q.data)
      }
    }
    return all.sort((a, b) => {
      if (!a.dueDate) return 1
      if (!b.dueDate) return -1
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    })
  }, [queries])

  return { data: items, isLoading, isError, queries }
}
