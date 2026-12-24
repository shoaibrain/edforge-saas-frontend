/**
 * The exams with papers still to write, for "Not on the clock": the setup
 * attention read's `exam_not_ready` items. Who writes each paper is proposed
 * (edforge #2426), so nothing is read or said while `acadExamWriters` is off.
 * Null while it isn't known which papers are written.
 */
import { useMemo } from 'react'
import { useSetupAttention, type ExamWritersProposed } from '@edforge/api-client/hooks'
import { useFeature } from '@edforge/api-client/features'
import type { ExamToWrite } from './model/leader-page'

export function useExamsToWrite(schoolId: string, today: string, { canRead }: { canRead: boolean }): ExamToWrite[] | null {
  const on = useFeature('acadExamWriters')
  const attention = useSetupAttention(schoolId, { date: today, canRead: canRead && on })
  return useMemo(() => {
    if (!on || attention.state !== 'ready' || !attention.data) return null
    return attention.data.items.flatMap((it) => {
      if (it.kind !== 'exam_not_ready') return []
      const p = it as typeof it & ExamWritersProposed
      return p.papersNotWritten ? [{ examName: p.examName, startDate: p.startDate, papersNotWritten: p.papersNotWritten, papersWithoutWriter: p.papersWithoutWriter }] : []
    })
  }, [on, attention.state, attention.data])
}
