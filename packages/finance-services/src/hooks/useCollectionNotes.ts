import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { CollectionNote, CollectionNoteInput } from '@edforge/types'
import { createCollectionNote, getCollectionNotes } from '../services/collection-notes.service'
import { paymentKeys } from './usePayments'
import { useMoneyMutation } from './useMoneyMutation'

export const collectionNoteKeys = {
  all: ['collection-notes'] as const,
  student: (schoolId: string, studentId: string) => [...collectionNoteKeys.all, schoolId, studentId] as const,
}

export function useCollectionNotes(schoolId: string, studentId: string, enabled = true) {
  return useQuery({
    queryKey: collectionNoteKeys.student(schoolId, studentId),
    queryFn: () => getCollectionNotes(schoolId, studentId),
    enabled: enabled && !!schoolId && !!studentId,
    staleTime: 30_000,
  })
}

export function useCreateCollectionNote(schoolId: string) {
  const queryClient = useQueryClient()
  return useMoneyMutation<CollectionNote, Error, CollectionNoteInput>({
    mutationFn: (body) => createCollectionNote(schoolId, body),
    onSettled: (_note, _error, body) => {
      queryClient.invalidateQueries({ queryKey: collectionNoteKeys.student(schoolId, body.studentId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
    },
  })
}
