import type { ImportUndoResultDto } from '@aibrains/shared-types'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiPost } from '../../../../lib/api'
import { studentKeys } from '../../../../hooks/useStudents'

/**
 * Undo a finished import job: removes the students it created while nothing
 * hangs off them, 200 a call (`nextFromRow` continues). `dryRun` only says
 * what would be removed and what stays.
 */
export function useUndoStudentImport(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ jobId, ...body }: { jobId: string; dryRun?: boolean; fromRow?: number }) =>
      apiPost<ImportUndoResultDto>(`/academics/students/import/jobs/${encodeURIComponent(jobId)}/undo`, { ...body, schoolId }),
    onSuccess: (_result, { dryRun }) => {
      if (dryRun) return
      queryClient.invalidateQueries({ queryKey: studentKeys.lists() })
      queryClient.invalidateQueries({ queryKey: studentKeys.importJobs(schoolId) })
    },
  })
}
