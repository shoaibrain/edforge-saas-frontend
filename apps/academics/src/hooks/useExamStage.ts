/**
 * An exam in its scoring stage: the exam, its score sheets by paper and class,
 * and the classes the signed-in person teaches. Sheets come with the
 * school's `acadScoreSheets` switch; while it is off `on` is false and the
 * exam keeps its old page.
 */
import { useContext, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { ABACContext } from '@edforge/abac'
import { useExamScoreSheets } from '@edforge/api-client/hooks'
import { useExamsContext } from './useExamsContext'
import { getOwnStaffId } from '../services/staff.service'
import { getExam, getSections } from '../services/academics.service'
import { readAllPages } from '../lib/exams/paging'
import { classPapers } from '../lib/exams/stage'

export function useExamStage(examId: string) {
  const ctx = useExamsContext()
  const { schoolId, perms } = ctx
  const userId = useContext(ABACContext)?.user?.id
  /** A teacher scores their own papers; someone who may move the exam along checks everyone's. */
  const scorer = perms.view && perms.enterMarks && !perms.transition

  const exam = useQuery({ queryKey: ['exam', examId, schoolId], queryFn: () => getExam(examId, schoolId), enabled: !!schoolId && perms.view, staleTime: 60_000,
    // Report cards build after scoring closes: ask again until the server says they are done.
    refetchInterval: (q) => (q.state.data?.status === 'closed' && (q.state.data.resultGenerationStatus ?? 'pending') === 'pending' ? 5_000 : false) })
  const sheets = useExamScoreSheets(schoolId, examId, { canRead: perms.view })

  const ownStaff = useQuery({ queryKey: ['own-staff-id', userId], queryFn: () => getOwnStaffId(userId as string), enabled: scorer && !!userId, staleTime: 600_000 })
  const yearId = exam.data?.academicYearId ?? ''
  const sections = useQuery({
    queryKey: ['exam-stage-sections', schoolId, yearId],
    queryFn: async () => (await readAllPages((cursor) => getSections({ schoolId, academicYearId: yearId, limit: 100, cursor }))).items as SectionResponseDto[],
    enabled: scorer && !!schoolId && !!yearId,
    staleTime: 300_000,
  })

  const papers = useMemo(() => {
    const all = classPapers(sheets.data?.items ?? [])
    if (!scorer) return all
    const staff = ownStaff.data
    const mine = new Set((sections.data ?? []).filter((s) => !!staff && (s.primaryTeacherId === staff || (s.coTeacherIds ?? []).includes(staff))).map((s) => s.sectionId))
    return all.filter((p) => mine.has(p.sectionId))
  }, [sheets.data, scorer, ownStaff.data, sections.data])

  return {
    ctx,
    scorer,
    exam: exam.data,
    papers,
    /** Course names in the order the sheets came, which is the exam's order of papers. */
    sheetOrder: (sheets.data?.items ?? []).map((s) => s.courseName ?? ''),
    on: sheets.state !== 'off',
    /** When the exam on the page was read, for the offline line. */
    readAt: exam.dataUpdatedAt,
    loading: exam.isLoading || sheets.state === 'loading' || (scorer && (ownStaff.isLoading || sections.isLoading)),
    error: exam.error ?? (sheets.state === 'failed' ? sheets.error ?? new Error('sheets') : null) ?? (scorer ? (ownStaff.error ?? sections.error) : null),
    denied: !perms.view || sheets.state === 'refused',
    reload: () => {
      void exam.refetch()
      sheets.refetch()
      if (scorer) {
        void ownStaff.refetch()
        void sections.refetch()
      }
    },
  }
}

export type ExamStageRead = ReturnType<typeof useExamStage>
