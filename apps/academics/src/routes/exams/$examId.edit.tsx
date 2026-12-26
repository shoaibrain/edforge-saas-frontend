/**
 * Edit exam — /academics/exams/:examId/edit (plan §5.2). Needs exams:update
 * and a Draft or Scheduled exam; any other status goes back to the exam with
 * a note. A Scheduled exam's marks are read in full before a paper can be
 * removed or have its parts changed (R3, B8).
 */
import { useEffect, useMemo } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { EmptyState, LoadingState, NoAccess, ReadState } from '@edforge/ui'
import { ExamFormPage } from '../../components/exams/form/ExamFormPage'
import { useExamsContext } from '../../hooks/useExamsContext'
import { useExam, useYearExams } from '../../hooks/useExams'
import { useExamCourses } from '../../hooks/useExamCourses'
import { useExamScoresAll } from '../../hooks/useExamScores'
import { useAcademicsI18n } from '../../lib/i18n'
import { failedReads } from '../../lib/exams/reads'

export function ExamEditPage() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const { examId } = useParams({ strict: false }) as { examId: string }
  const ctx = useExamsContext()
  const exam = useExam(examId, ctx.schoolId, ctx.perms.view)
  const papers = useExamCourses(examId, ctx.schoolId, ctx.perms.view)
  const year = useYearExams(ctx.schoolId, ctx.academicYearId, ctx.perms.view)
  const scheduled = exam.data?.status === 'scheduled'
  const scores = useExamScoresAll(examId, ctx.schoolId, ctx.perms.view && scheduled)
  const withMarks = useMemo(() => {
    if (!scheduled) return new Set<string>()
    if (!scores.isComplete || !scores.data) return null
    return new Set([...scores.data.byPaper.entries()].filter(([, m]) => m.size > 0).map(([id]) => id))
  }, [scheduled, scores.isComplete, scores.data])
  const marksCount = scheduled ? (scores.isComplete ? (scores.data?.items.length ?? 0) : null) : 0
  const locked = !!exam.data && exam.data.status !== 'draft' && exam.data.status !== 'scheduled'

  useEffect(() => {
    if (!locked) return
    toast.info(t('examModule.form.startedNote'))
    navigate({ to: '/exams/$examId', params: { examId }, search: {} as never, replace: true })
  }, [locked, examId, navigate, t])

  if (!ctx.perms.edit && !exam.isLoading) return <NoAccess title={t('noAccess.editExam')} who={t('noAccess.examsWho')} />
  if (exam.isLoading || papers.isLoading || year.isLoading || ctx.termsLoading || ctx.patternLoading || ctx.gradesLoading || locked) return <LoadingState className="py-24" label={t('examModule.form.loading')} />
  const notFound = <EmptyState className="py-24" title={t('examModule.form.notFound')} />
  if (!exam.data && readApiError(exam.error).status === 404) return notFound
  // Saving from a form seeded with a failed read would drop papers or miss a clash.
  const failed = failedReads([exam, ...ctx.reads, papers, ...(ctx.academicYearId ? [year] : [])])
  if (failed.length) return <div className="p-6"><ReadState reads={failed}>{null}</ReadState></div>
  if (!exam.data) return notFound
  return (
    <ExamFormPage
      key={exam.data.examId}
      ctx={ctx}
      mode="edit"
      exam={exam.data}
      savedPapers={papers.data?.items ?? []}
      yearExams={year.data?.items ?? []}
      withMarks={withMarks}
      marksCount={marksCount}
    />
  )
}
