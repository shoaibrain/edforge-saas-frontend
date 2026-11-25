/**
 * Close the year (Settings → Academic setup → Years, on the current year):
 * promote students into the next year grade by grade, then close the year's
 * enrollments and make the next year current. Promotion comes first: the
 * server refuses to promote an enrollment the close has ended.
 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, Modal, Skeleton, Tabs } from '@edforge/ui'
import { CloseStep } from './CloseStep'
import { PromoteStep, type GradeOutcome } from './PromoteStep'
import { getSchoolGrades, type EvaluationResponse } from './year-end.service'
import { gradeLabel, orderGrades, yearEndRefusal, type YearOption } from './year-end'

type Step = 'promote' | 'close'

export interface YearEndFlowProps {
  schoolId: string
  year: YearOption
  years: readonly YearOption[]
  calendarSystem: string
  canPromote: boolean
  canClose: boolean
  onClose: () => void
}

export function YearEndFlow({ schoolId, year, years, calendarSystem, canPromote, canClose, onClose }: YearEndFlowProps) {
  const { t } = useTranslation('settings')
  const grades = useQuery({
    queryKey: ['yearEnd', 'grades', schoolId],
    queryFn: () => getSchoolGrades(schoolId),
    select: orderGrades,
    retry: false,
  })
  const [step, setStep] = useState<Step>('promote')
  const [targetYearId, setTargetYearId] = useState<string | null>(null)
  const [outcomes, setOutcomes] = useState<Record<string, GradeOutcome>>({})
  const queryClient = useQueryClient()

  // A grade is promoted once its decisions are all saved here, or when the
  // server has no student in it left to decide.
  const promoted = (grade: string) => {
    const outcome = outcomes[grade]
    if (outcome) return outcome.pending.length === 0
    const evaluated = targetYearId ? queryClient.getQueryData<EvaluationResponse>(['yearEnd', 'evaluate', schoolId, year.id, targetYearId, grade]) : undefined
    return evaluated?.results.length === 0
  }
  const unpromoted = grades.data ? grades.data.filter((g) => !promoted(g)).map((g) => gradeLabel(g, t)) : null

  return (
    <Modal open onClose={onClose} title={t('yearEnd.title', { year: year.name })} description={t('yearEnd.description')} size="2xl">
      <div className="flex flex-col gap-4">
        <Tabs
          variant="line"
          value={step}
          onChange={(v) => setStep(v as Step)}
          aria-label={t('yearEnd.stepsAria')}
          tabs={[
            { id: 'promote', label: t('yearEnd.steps.promote') },
            { id: 'close', label: t('yearEnd.steps.close') },
          ]}
        />
        {step === 'promote' &&
          (grades.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : grades.isError ? (
            <InlineAlert variant="danger">{yearEndRefusal(grades.error, t)}</InlineAlert>
          ) : grades.data.length === 0 ? (
            <InlineAlert variant="warning">{t('yearEnd.noGrades')}</InlineAlert>
          ) : (
            <PromoteStep
              schoolId={schoolId}
              fromYear={year}
              years={years}
              grades={grades.data}
              calendarSystem={calendarSystem}
              canCommit={canPromote}
              targetYearId={targetYearId}
              onTargetYear={setTargetYearId}
              outcomes={outcomes}
              onOutcome={(grade, outcome) => setOutcomes((prev) => ({ ...prev, [grade]: outcome }))}
            />
          ))}
        {step === 'close' && (
          <CloseStep schoolId={schoolId} year={year} years={years} calendarSystem={calendarSystem} canClose={canClose} nextYearId={targetYearId} unpromotedGrades={unpromoted} />
        )}
      </div>
    </Modal>
  )
}
