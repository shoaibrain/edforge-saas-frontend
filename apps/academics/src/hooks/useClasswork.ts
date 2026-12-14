/**
 * useClasswork Hooks
 *
 * React Query hooks for classwork items, topics, and reordering.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { showErrorToast } from '../lib/requestIdToast'
import {
  getClassworkItems,
  createClassworkItem,
  updateClassworkItem,
  deleteClassworkItem,
  createClassworkTopic,
  updateClassworkTopic,
  deleteClassworkTopic,
  reorderClassworkItems,
} from '../services/academics.service'

// ============================================================================
// QUERY KEYS
// ============================================================================

export const classworkKeys = {
  all: ['classwork'] as const,
  section: (sectionId: string) => [...classworkKeys.all, sectionId] as const,
}

// ============================================================================
// QUERIES
// ============================================================================

export function useClassworkItems(sectionId: string, schoolId: string, enabled = true) {
  return useQuery({
    queryKey: classworkKeys.section(sectionId),
    queryFn: () => getClassworkItems(sectionId, schoolId),
    enabled: enabled && !!sectionId && !!schoolId,
    staleTime: 2 * 60 * 1000,
  })
}

// ============================================================================
// CLASSWORK ITEM MUTATIONS
// ============================================================================

export function useCreateClassworkItem(sectionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createClassworkItem,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: classworkKeys.section(sectionId) })
      toast.success('Classwork item created')
    },
    onError: (err) => showErrorToast('Failed to create classwork item', err),
  })
}

export function useUpdateClassworkItem(sectionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      itemId,
      schoolId,
      sectionId: secId,
      data,
    }: {
      itemId: string
      schoolId: string
      sectionId: string
      data: Record<string, unknown>
    }) => updateClassworkItem(itemId, schoolId, secId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: classworkKeys.section(sectionId) })
      toast.success('Classwork item updated')
    },
    onError: (err) => showErrorToast('Failed to update classwork item', err),
  })
}

export function useDeleteClassworkItem(sectionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      itemId,
      schoolId,
      sectionId: secId,
    }: {
      itemId: string
      schoolId: string
      sectionId: string
    }) => deleteClassworkItem(itemId, schoolId, secId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: classworkKeys.section(sectionId) })
      toast.success('Classwork item deleted')
    },
    onError: (err) => showErrorToast('Failed to delete classwork item', err),
  })
}

// ============================================================================
// TOPIC MUTATIONS
// ============================================================================

export function useCreateClassworkTopic(sectionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createClassworkTopic,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: classworkKeys.section(sectionId) })
      toast.success('Topic created')
    },
    onError: (err) => showErrorToast('Failed to create topic', err),
  })
}

export function useUpdateClassworkTopic(sectionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      topicId,
      schoolId,
      sectionId: secId,
      data,
    }: {
      topicId: string
      schoolId: string
      sectionId: string
      data: { name?: string; sortOrder?: number }
    }) => updateClassworkTopic(topicId, schoolId, secId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: classworkKeys.section(sectionId) })
    },
    onError: (err) => showErrorToast('Failed to update topic', err),
  })
}

export function useDeleteClassworkTopic(sectionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      topicId,
      schoolId,
      sectionId: secId,
    }: {
      topicId: string
      schoolId: string
      sectionId: string
    }) => deleteClassworkTopic(topicId, schoolId, secId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: classworkKeys.section(sectionId) })
      toast.success('Topic deleted')
    },
    onError: (err) => showErrorToast('Failed to delete topic', err),
  })
}

// ============================================================================
// REORDER
// ============================================================================

export function useReorderClassworkItems(sectionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: reorderClassworkItems,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: classworkKeys.section(sectionId) })
    },
    onError: (err) => showErrorToast('Failed to reorder items', err),
  })
}
