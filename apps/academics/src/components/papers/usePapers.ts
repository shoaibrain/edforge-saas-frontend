/** Data for the papers screen (student documents, handoff 1.9). */
import { useContext } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import {
  announcePaper,
  announceReplacement,
  completePaper,
  deletePaper,
  listPapers,
  paperKeys,
  restorePaper,
  setPaperHold,
  type NewPaper,
  type Paper,
} from '@edforge/api-client/school-life'
import { presignedUpload, type UploadProgress } from '../../lib/presigned-upload'
import { HOLD_ROLES, LINK_REFRESH_MS, MANAGER_ROLES, scanPollDelay } from './papers-model'

export interface PapersRole {
  /** Leaders and the office add, replace and delete. */
  manager: boolean
  /** Only the principal and an organization admin place a legal hold. */
  hold: boolean
  guardian: boolean
}

export function usePapersRole(schoolId: string): PapersRole {
  const user = useContext(ABACContext)?.user
  if (!user) return { manager: false, hold: false, guardian: false }
  const roles = [user.assignments?.[schoolId], ...(user.schoolRoles?.[schoolId] ?? [])].filter((r): r is NonNullable<typeof r> => !!r) as string[]
  const admin = user.globalRole === 'TenantAdmin'
  return {
    manager: admin || roles.some((r) => MANAGER_ROLES.has(r)),
    hold: admin || roles.some((r) => HOLD_ROLES.has(r)),
    guardian: !admin && roles.length > 0 && roles.every((r) => r === 'Parent'),
  }
}

export const usePapersOn = () => useFeature('acadStudentDocuments')

export function usePapers(studentId: string, schoolId: string, guardian: boolean, enabled = true) {
  return useQuery({
    queryKey: paperKeys.list(studentId, schoolId),
    queryFn: () => listPapers(studentId, schoolId, guardian ? 'Parent' : 'Staff'),
    enabled: enabled && !!studentId && !!schoolId,
    staleTime: LINK_REFRESH_MS,
    refetchInterval: (q) => (q.state.data?.items.some((p) => p.status === 'scanning') ? scanPollDelay(q.state.dataUpdateCount) : LINK_REFRESH_MS),
  })
}

type Progress = (p: UploadProgress) => void

export function usePaperActions(studentId: string, schoolId: string) {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: paperKeys.list(studentId, schoolId) })

  const add = useMutation({
    mutationFn: ({ file, body, onProgress }: { file: File; body: Omit<NewPaper, 'fileName' | 'fileType' | 'fileSize'>; onProgress?: Progress }) =>
      presignedUpload(
        file,
        {
          announce: () => announcePaper(studentId, schoolId, { ...body, fileName: file.name, fileType: file.type as NewPaper['fileType'], fileSize: file.size }),
          uploadUrl: (a) => a.uploadUrl,
          confirm: (a) => completePaper(studentId, a.document.documentId, schoolId),
          discard: (a) => deletePaper(studentId, a.document.documentId, schoolId),
        },
        onProgress,
      ),
    onSettled: refresh,
  })

  const replace = useMutation({
    mutationFn: ({ paper, file, onProgress }: { paper: Paper; file: File; onProgress?: Progress }) =>
      presignedUpload(
        file,
        {
          announce: () =>
            announceReplacement(studentId, paper.documentId, schoolId, {
              documentType: paper.documentType,
              fileName: file.name,
              fileType: file.type as NewPaper['fileType'],
              fileSize: file.size,
              ...(paper.issuerDocumentIdentificationCode && { issuerDocumentIdentificationCode: paper.issuerDocumentIdentificationCode }),
              ...(paper.documentTitle && { documentTitle: paper.documentTitle }),
            }),
          uploadUrl: (a) => a.uploadUrl,
          confirm: (a) => completePaper(studentId, a.document.documentId, schoolId),
          discard: (a) => deletePaper(studentId, a.document.documentId, schoolId),
        },
        onProgress,
      ),
    onSettled: refresh,
  })

  const hold = useMutation({
    mutationFn: ({ paper, hold: on, reason }: { paper: Paper; hold: boolean; reason?: string }) =>
      setPaperHold(studentId, paper.documentId, schoolId, on ? { legalHold: true, reason: reason ?? '' } : { legalHold: false }),
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: (paper: Paper) => deletePaper(studentId, paper.documentId, schoolId), onSuccess: refresh })
  const restore = useMutation({ mutationFn: (paper: Paper) => restorePaper(studentId, paper.documentId, schoolId), onSuccess: refresh })
  return { add, replace, hold, remove, restore }
}
