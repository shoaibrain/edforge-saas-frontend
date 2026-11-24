import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getClassworkAttachments, removeClassworkAttachment } from '../services/academic-files.service'

export const classworkAttachmentKeys = {
  all: ['classwork-attachments'] as const,
  item: (itemId: string) => [...classworkAttachmentKeys.all, itemId] as const,
}

/** Download links are signed for ten minutes, so the list is read again before they lapse. */
const SIGNED_LINK_REFRESH_MS = 8 * 60 * 1000

export function useClassworkAttachments(itemId: string, schoolId: string, sectionId: string) {
  return useQuery({
    queryKey: classworkAttachmentKeys.item(itemId),
    queryFn: () => getClassworkAttachments(itemId, schoolId, sectionId),
    enabled: !!itemId && !!schoolId && !!sectionId,
    staleTime: SIGNED_LINK_REFRESH_MS,
    refetchInterval: SIGNED_LINK_REFRESH_MS,
  })
}

/** Reads the item's files again after one is added. */
export function useRefreshClassworkFiles(itemId: string) {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: classworkAttachmentKeys.item(itemId) })
}

/** Refusals are the caller's to show. */
export function useRemoveClassworkAttachment(itemId: string, schoolId: string, sectionId: string) {
  const refresh = useRefreshClassworkFiles(itemId)
  return useMutation({
    mutationFn: (attachmentId: string) => removeClassworkAttachment(itemId, attachmentId, schoolId, sectionId),
    onSuccess: () => refresh(),
  })
}
