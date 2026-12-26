/**
 * Plan this year's exams — /academics/exams/plan (#1204). A static route,
 * so it outranks /exams/$examId. Needs exams:create.
 */
import { LoadingState, NoAccess, ReadState } from '@edforge/ui'
import { NoCurrentAcademicYearEmptyState } from '../../components/common'
import { PlanYearPage } from '../../components/exams/plan/PlanYearPage'
import { useExamsContext } from '../../hooks/useExamsContext'
import { useYearExams } from '../../hooks/useExams'
import { useAcademicsI18n } from '../../lib/i18n'
import { failedReads } from '../../lib/exams/reads'

export function ExamPlanPage() {
  const { t } = useAcademicsI18n()
  const ctx = useExamsContext()
  const year = useYearExams(ctx.schoolId, ctx.academicYearId, ctx.perms.view)

  const failed = failedReads([...ctx.reads, ...(ctx.academicYearId && ctx.perms.view ? [year] : [])])
  if (failed.length) return <div className="p-6"><ReadState reads={failed}>{null}</ReadState></div>
  if (!ctx.yearLoading && !ctx.year) return <div className="p-6"><NoCurrentAcademicYearEmptyState /></div>
  if (!ctx.perms.create) return <NoAccess title={t('noAccess.planExams')} who={t('noAccess.examsWho')} />
  if (ctx.yearLoading || ctx.termsLoading || ctx.patternLoading || ctx.gradesLoading || year.isLoading) return <LoadingState className="py-24" label={t('examModule.form.loading')} />
  return <PlanYearPage ctx={ctx} yearExams={year.data?.items ?? []} />
}
