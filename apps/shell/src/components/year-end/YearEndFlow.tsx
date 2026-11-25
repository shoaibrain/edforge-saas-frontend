/**
 * Close the year (Settings → Academic setup → Years, on the current year):
 * promote students into the next year, grade by grade.
 */
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, Modal, Skeleton } from '@edforge/ui'
import { useState } from 'react'
import { PromoteStep, type YearOption } from './PromoteStep'
import { getSchoolGrades } from './year-end.service'
import { orderGrades, yearEndRefusal } from './year-end'

export interface YearEndFlowProps {
  schoolId: string
  year: YearOption
  years: readonly YearOption[]
  canPromote: boolean
  onClose: () => void
}

export function YearEndFlow({ schoolId, year, years, canPromote, onClose }: YearEndFlowProps) {
  const { t } = useTranslation('settings')
  const grades = useQuery({
    queryKey: ['yearEnd', 'grades', schoolId],
    queryFn: () => getSchoolGrades(schoolId),
    select: orderGrades,
    retry: false,
  })
  const [targetYearId, setTargetYearId] = useState<string | null>(null)

  return (
    <Modal open onClose={onClose} title={t('yearEnd.title', { year: year.name })} description={t('yearEnd.description')} size="2xl">
      {grades.isPending ? (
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
      )}
    </Modal>
  )
}
