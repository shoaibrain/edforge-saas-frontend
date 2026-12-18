/**
 * An exam's results (/academics/exams/:examId/results, AC-13,
 * `exams/results.html`). Route trace: shell `academicsRoute` (/academics/$)
 * → academics `examResultsRoute` (/exams/$examId/results) →
 * routes/exams/$examId.results.tsx → this page, on every width.
 *
 * The exam's frame with the lifecycle card; Publish to families is its
 * primary action and asks first in a sheet. The sheet's count is the draft
 * cards the Overview counts as ready to publish. Published results have no
 * Take back (EX-9 is not served).
 */
import { useMemo } from 'react'
import { useParams } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Lock } from 'lucide-react'
import { readApiError } from '@edforge/api-client/errors'
import { EmptyState, LoadingState, useIsPhone } from '@edforge/ui'
import { ExamHero } from '../../components/exams/detail/ExamHero'
import { ResultSheet } from '../../components/exams/results/ResultSheet'
import { openReportCardPrint } from '../../components/exams/ReportCardPrint'
import { examGrades } from '../../components/exams/list/examsSheet'
import { useExamsContext } from '../../hooks/useExamsContext'
import { useExam } from '../../hooks/useExams'
import { useExamDetail } from '../../hooks/useExamDetail'
import { useAllResultCards } from '../../hooks/useResultCards'
import { useSchoolProfile } from '../../hooks/useSchool'
import { examAbilities } from '../../lib/exams/abilities'
import { cardStats } from '../../lib/exams/cards'
import { resultRows } from '../../lib/exams/result-sheet'
import { useAcademicsI18n } from '../../lib/i18n'

export function ExamResultsPage() {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.results.${key}`, o)
  const { examId } = useParams({ strict: false }) as { examId: string }
  const ctx = useExamsContext()
  const phone = useIsPhone()
  const allowed = ctx.perms.view && ctx.perms.viewCards
  const examQuery = useExam(examId, ctx.schoolId, allowed)
  const exam = examQuery.data
  const data = useExamDetail(exam, ctx.schoolId, allowed)
  const abilities = examAbilities({ can: ctx.perms, status: exam?.status, mine: null })
  const built = exam?.resultGenerationStatus === 'generated'
  const cards = useAllResultCards(examId, ctx.schoolId, !!exam && built && allowed)
  const items = cards.data?.items ?? null
  const stats = cardStats(items, ctx.scheme)
  const profile = useSchoolProfile(ctx.schoolId || null)
  const rows = useMemo(() => (items ? resultRows(items, ctx.scheme) : null), [items, ctx.scheme])

  if (!allowed || readApiError(examQuery.error).status === 403) {
    return <div className="p-6"><EmptyState icon={<Lock className="h-6 w-6" aria-hidden="true" />} title={k('refused.title')} description={k('refused.body')} /></div>
  }
  if (examQuery.isLoading) return <LoadingState className="py-24" label={t('examModule.detail.loading')} />
  if (!exam) return <div className="p-6"><EmptyState title={t('examModule.detail.notFoundTitle')} description={t('examModule.detail.notFoundDescription')} /></div>

  const school = profile.data?.name ?? ''
  const draftCards = items ? items.filter((c) => c.status === 'draft').length : null
  const students = items?.length ?? 0
  const sub = [examGrades(t, exam.gradeLevels ?? [], ctx.gradeOrder, ctx.gradeLabel), items ? k('students', { count: students, value: formatNumber(students) }) : null].filter(Boolean).join(' · ')
  const print = items?.length && !phone
    ? { label: k('print'), onPress: () => void (openReportCardPrint(items, exam, school) || toast.error(t('examModule.page.printBlocked'))) }
    : undefined

  return (
    <ExamHero
      ctx={ctx}
      exam={exam}
      data={data}
      abilities={abilities}
      teacher={false}
      draftCards={draftCards}
      withNg={stats?.withNg ?? null}
      onClosed={() => undefined}
      print={print}
      title={k('title', { exam: exam.examName })}
      sub={sub}
      quiet
      hold={items?.length === 0}
    >
      <ResultSheet ctx={ctx} exam={exam} rows={rows} loading={cards.isLoading} school={school} canRemark={abilities.editCards} canRetry={abilities.transition} />
    </ExamHero>
  )
}
