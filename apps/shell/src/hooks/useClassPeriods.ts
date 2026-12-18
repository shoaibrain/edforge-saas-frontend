/**
 * Class Period React Query Hooks
 *
 * Provides data fetching and mutation hooks for ClassPeriod CRUD.
 */

import { useQuery } from '@tanstack/react-query'
import {
  getClassPeriods,
} from '../services/class-period.service'
import type {
  ClassPeriodListResponseDto,
} from '@aibrains/shared-types'

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================

export const classPeriodKeys = {
  all: ['class-periods'] as const,
  list: (schoolId: string) => [...classPeriodKeys.all, 'list', schoolId] as const,
  detail: (schoolId: string, periodId: string) =>
    [...classPeriodKeys.list(schoolId), periodId] as const,
}

// ============================================================================
// QUERY HOOKS
// ============================================================================

export function useClassPeriods(schoolId: string, enabled = true) {
  return useQuery<ClassPeriodListResponseDto, Error>({
    queryKey: classPeriodKeys.list(schoolId),
    queryFn: () => getClassPeriods(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}
