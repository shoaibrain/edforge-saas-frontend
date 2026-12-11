/**
 * Bell Schedule React Query Hooks
 *
 * Provides data fetching and mutation hooks for BellSchedule CRUD.
 */

import { retrySingleHolder } from '@edforge/api-client'
import { REFUSAL_SHOWN } from './useWriteErrorToast'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getBellSchedules,
  getBellSchedule,
  createBellSchedule,
  updateBellSchedule,
  deleteBellSchedule,
  applyBellSchedulePreset,
  setDefaultBellSchedule,
  type BellScheduleListResponseDto,
} from '../services/bell-schedule.service'
import { invalidateAfterBellWrite } from '../lib/scheduling/invalidate'
import type { ApplyBellSchedulePresetDto } from '@aibrains/shared-types'
import type { BellScheduleResponseDto, CreateBellScheduleDto, UpdateBellScheduleDto } from '@edforge/types/scheduling'

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================

export const bellScheduleKeys = {
  all: ['bell-schedules'] as const,
  list: (schoolId: string) => [...bellScheduleKeys.all, 'list', schoolId] as const,
  effectiveOn: (schoolId: string, date: string) => [...bellScheduleKeys.list(schoolId), 'effective-on', date] as const,
  detail: (schoolId: string, bellScheduleId: string) =>
    [...bellScheduleKeys.list(schoolId), bellScheduleId] as const,
}

// ============================================================================
// QUERY HOOKS
// ============================================================================

/** Every bell set, or with `effectiveOn` only those in effect on that date. */
export function useBellSchedules(schoolId: string, enabled = true, effectiveOn?: string) {
  return useQuery<BellScheduleListResponseDto, Error>({
    queryKey: effectiveOn ? bellScheduleKeys.effectiveOn(schoolId, effectiveOn) : bellScheduleKeys.list(schoolId),
    queryFn: () => getBellSchedules(schoolId, effectiveOn),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

export function useBellSchedule(schoolId: string, bellScheduleId: string, enabled = true) {
  return useQuery<BellScheduleResponseDto, Error>({
    queryKey: bellScheduleKeys.detail(schoolId, bellScheduleId),
    queryFn: () => getBellSchedule(schoolId, bellScheduleId),
    enabled: enabled && !!schoolId && !!bellScheduleId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

// ============================================================================
// MUTATION HOOKS
// ============================================================================

export function useCreateBellSchedule(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: CreateBellScheduleDto) =>
      data.isDefault ? retrySingleHolder(() => createBellSchedule(schoolId, data, REFUSAL_SHOWN)) : createBellSchedule(schoolId, data, REFUSAL_SHOWN),
    onSuccess: () => {
      void invalidateAfterBellWrite(queryClient, schoolId)
    },
  })
}

export function useUpdateBellSchedule(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ bellScheduleId, data }: { bellScheduleId: string; data: UpdateBellScheduleDto }) =>
      updateBellSchedule(schoolId, bellScheduleId, data, REFUSAL_SHOWN),
    onSuccess: () => {
      void invalidateAfterBellWrite(queryClient, schoolId)
    },
  })
}

export function useDeleteBellSchedule(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (bellScheduleId: string) => deleteBellSchedule(schoolId, bellScheduleId, REFUSAL_SHOWN),
    onSuccess: () => {
      void invalidateAfterBellWrite(queryClient, schoolId)
    },
  })
}

export function useApplyBellSchedulePreset(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: ApplyBellSchedulePresetDto) =>
      data.isDefault ? retrySingleHolder(() => applyBellSchedulePreset(schoolId, data, REFUSAL_SHOWN)) : applyBellSchedulePreset(schoolId, data, REFUSAL_SHOWN),
    onSuccess: () => {
      void invalidateAfterBellWrite(queryClient, schoolId)
    },
  })
}

/** Another default being set at the same moment answers SINGLE_HOLDER_CONTENDED: try once more. */
export function useSetDefaultBellSchedule(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (bellScheduleId: string) =>
      retrySingleHolder(() => setDefaultBellSchedule(schoolId, bellScheduleId, REFUSAL_SHOWN)),
    onSettled: () => {
      void invalidateAfterBellWrite(queryClient, schoolId)
    },
  })
}
