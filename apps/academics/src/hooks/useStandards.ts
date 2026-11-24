/**
 * The school's learning standards: frameworks, the catalogue, coverage for a
 * year, and the dry runs and writes of the framework import and the course
 * standards move. A dry run is a mutation, so each preview asks again.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createContentStandard,
  getContentStandards,
  getLearningStandards,
  getStandardsCoverage,
  importLearningStandards,
  migrateCourseStandards,
} from '../services/standards.service'
import type { CreateContentStandardBody } from '../types/wave1'
import { courseKeys } from './useCourses'

export const standardsKeys = {
  all: ['standards'] as const,
  frameworks: (schoolId: string) => [...standardsKeys.all, 'frameworks', schoolId] as const,
  catalogue: (schoolId: string) => [...standardsKeys.all, 'catalogue', schoolId] as const,
  coverage: (schoolId: string, yearId: string) => [...standardsKeys.all, 'coverage', schoolId, yearId] as const,
}

export function useContentStandards(schoolId: string) {
  return useQuery({
    queryKey: standardsKeys.frameworks(schoolId),
    queryFn: () => getContentStandards(schoolId),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

export function useLearningStandards(schoolId: string, enabled = true) {
  return useQuery({
    queryKey: standardsKeys.catalogue(schoolId),
    queryFn: () => getLearningStandards(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

export function useStandardsCoverage(schoolId: string, yearId: string | undefined) {
  return useQuery({
    queryKey: standardsKeys.coverage(schoolId, yearId ?? ''),
    queryFn: () => getStandardsCoverage(schoolId, yearId as string),
    enabled: !!schoolId && !!yearId,
    staleTime: 2 * 60 * 1000,
    retry: false,
  })
}

export function useCreateContentStandard(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateContentStandardBody) => createContentStandard(schoolId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: standardsKeys.frameworks(schoolId) }),
  })
}

export function useImportPreview(schoolId: string) {
  return useMutation({
    mutationFn: ({ contentStandardId, csv }: { contentStandardId: string; csv: string }) =>
      importLearningStandards(schoolId, contentStandardId, { format: 'csv', csv, dryRun: true }),
  })
}

export function useImportStandards(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ contentStandardId, csv }: { contentStandardId: string; csv: string }) =>
      importLearningStandards(schoolId, contentStandardId, { format: 'csv', csv }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: standardsKeys.all }),
  })
}

export function useMoveStandardsPreview(schoolId: string) {
  return useMutation({ mutationFn: () => migrateCourseStandards(schoolId, { detail: true }) })
}

export function useMoveCourseStandards(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => migrateCourseStandards(schoolId, { confirm: true, detail: true }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: courseKeys.all })
      void queryClient.invalidateQueries({ queryKey: standardsKeys.all })
    },
  })
}
