/**
 * Create exam — /academics/exams/new (plan §5.2). A static route, so it
 * outranks /exams/$examId. Needs exams:create.
 */
import { useFeature } from '@edforge/api-client/features'
import { useSearch } from '@tanstack/react-router'
import { LoadingState, NoAccess } from '@edforge/ui'
import { NoCurrentAcademicYearEmptyState } from '../../components/common'
import { PlanExam } from '../../components/exams/plan-one/PlanExam'
import { ExamFormPage } from '../../components/exams/form/ExamFormPage'
import { useExamsContext } from '../../hooks/useExamsContext'
import { useYearExams } from '../../hooks/useExams'
import { validateExamFormSearch } from '../../lib/exams/search'
import { useAcademicsI18n } from '../../lib/i18n'

export function ExamCreatePage() {
  const { t } = useAcademicsI18n()
  const ctx = useExamsContext()
  const search = validateExamFormSearch(useSearch({ strict: false }) as Record<string, unknown>)
  const planner = useFeature('acadScoreSheets')
  const year = useYearExams(ctx.schoolId, ctx.academicYearId, ctx.perms.view)

  if (!ctx.yearLoading && !ctx.year) return <div className="p-6"><NoCurrentAcademicYearEmptyState /></div>
  if (!ctx.perms.create) return <NoAccess title={t('noAccess.planExams')} who={t('noAccess.examsWho')} />
  if (ctx.yearLoading || ctx.termsLoading || ctx.patternLoading || ctx.gradesLoading || year.isLoading) return <LoadingState className="py-24" label={t('examModule.form.loading')} />
  // Copying an exam keeps the longer form, which carries its papers over.
  if (planner && !search.copyFrom) return <PlanExam ctx={ctx} yearExams={year.data?.items ?? []} />
  return <ExamFormPage ctx={ctx} mode="create" yearExams={year.data?.items ?? []} withMarks={new Set()} marksCount={0} prefill={search} />
}
