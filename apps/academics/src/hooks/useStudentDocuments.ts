import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getStudentDocuments, removeStudentDocument } from '../services/academic-files.service'

export const studentDocumentKeys = {
  all: ['student-documents'] as const,
  list: (studentId: string, schoolId: string) => [...studentDocumentKeys.all, studentId, schoolId] as const,
}

/** Download links are signed for ten minutes, so the list is read again before they lapse. */
const SIGNED_LINK_REFRESH_MS = 8 * 60 * 1000

export function useStudentDocuments(studentId: string, schoolId: string) {
  return useQuery({
    queryKey: studentDocumentKeys.list(studentId, schoolId),
    queryFn: () => getStudentDocuments(studentId, schoolId),
    enabled: !!studentId && !!schoolId,
    staleTime: SIGNED_LINK_REFRESH_MS,
    refetchInterval: SIGNED_LINK_REFRESH_MS,
  })
}

/** Refusals are the caller's to show. */
export function useRemoveStudentDocument(studentId: string, schoolId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (documentId: string) => removeStudentDocument(studentId, documentId, schoolId),
    onSuccess: () => qc.invalidateQueries({ queryKey: studentDocumentKeys.list(studentId, schoolId) }),
  })
}
