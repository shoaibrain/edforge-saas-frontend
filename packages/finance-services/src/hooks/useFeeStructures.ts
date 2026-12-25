/**
 * useFeeStructures — TanStack Query hooks for fee structure CRUD
 *
 * Admin-only hooks for configuring school fee types.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import type { CreateFeeStructureDto, UpdateFeeStructureDto } from '@edforge/types'
import {
  getFeeStructures,
  getFeeStructureVersions,
  getFeeStructureUsage,
  createFeeStructure,
  updateFeeStructure,
  deleteFeeStructure,
} from '../services/fee-structures.service'
import { useFinancePaginatedQuery } from './useFinancePaginatedQuery'
import { drainPages } from '../utils/drain-pages'

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================

export const feeStructureKeys = {
  all: ['feeStructures'] as const,
  list: (schoolId: string) => [...feeStructureKeys.all, 'list', schoolId] as const,
  detail: (schoolId: string, id: string) =>
    [...feeStructureKeys.list(schoolId), id] as const,
}

// ============================================================================
// QUERIES
// ============================================================================

/**
 * Every fee structure at the school, across all pages. Billing pickers need the
 * complete list: a structure past the first page could not be billed at all.
 */
export function useFeeStructures(schoolId: string) {
  return useQuery({
    queryKey: feeStructureKeys.list(schoolId),
    queryFn: () =>
      drainPages((cursor) => getFeeStructures(schoolId, { limit: 100, ...(cursor ? { cursor } : {}) }), {
        maxPages: 20,
        keyOf: (fee) => fee.id,
      }),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
}

/** What each fee billed in the year (one read); refreshed with the fee list when a fee changes. */
export function useFeeStructureUsage(schoolId: string, academicYear: string | undefined) {
  return useQuery({
    queryKey: [...feeStructureKeys.list(schoolId), 'usage', academicYear ?? ''] as const,
    queryFn: () => getFeeStructureUsage(schoolId, academicYear as string),
    enabled: !!schoolId && !!academicYear,
    staleTime: 60 * 1000,
  })
}

export function useFeeStructureVersions(schoolId: string, feeStructureId: string | undefined) {
  return useQuery({
    queryKey: [...feeStructureKeys.list(schoolId), feeStructureId ?? '', 'versions'] as const,
    queryFn: () => getFeeStructureVersions(schoolId, feeStructureId as string),
    enabled: !!schoolId && !!feeStructureId,
    staleTime: 5 * 60 * 1000,
  })
}

export function useFeeStructuresInfinite(schoolId: string) {
  return useFinancePaginatedQuery({
    queryKey: [...feeStructureKeys.list(schoolId), 'infinite'] as const,
    queryFn: (params) => getFeeStructures(schoolId, params),
    filters: {},
    limit: 50,
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
}

// ============================================================================
// MUTATIONS
// ============================================================================

export function useCreateFeeStructure(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    networkMode: 'always',
    mutationFn: (data: CreateFeeStructureDto) =>
      createFeeStructure(schoolId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: feeStructureKeys.all })
    },
  })
}

export function useUpdateFeeStructure(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    networkMode: 'always',
    mutationFn: ({ id, data }: { id: string; data: UpdateFeeStructureDto }) =>
      updateFeeStructure(schoolId, id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: feeStructureKeys.all })
    },
  })
}

export function useDeleteFeeStructure(schoolId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    networkMode: 'always',
    mutationFn: (id: string) => deleteFeeStructure(schoolId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: feeStructureKeys.all })
    },
  })
}
