/**
 * Close the year (Settings → Academic setup → Years, on the current year):
 * promote students into the next year grade by grade, then close the year's
 * enrollments and make the next year current. Promotion comes first: the
 * server refuses to promote an enrollment the close has ended.
 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, Modal, Skeleton, Tabs } from '@edforge/ui'
import { CloseStep } from './CloseStep'
import { PromoteStep, type YearOption } from './PromoteStep'
import { getSchoolGrades } from './year-end.service'
import { orderGrades, yearEndRefusal } from './year-end'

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
              canCommit={canPromote}
              targetYearId={targetYearId}
              onTargetYear={setTargetYearId}
            />
          ))}
        {step === 'close' && (
          <CloseStep schoolId={schoolId} year={year} years={years} calendarSystem={calendarSystem} canClose={canClose} nextYearId={targetYearId} />
        )}
      </div>
    </Modal>
  )
}
