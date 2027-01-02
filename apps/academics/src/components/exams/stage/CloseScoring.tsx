/**
 * Ends an exam's scoring, which makes its report cards. The server refuses
 * while papers are unchecked; closing before the last day asks why, and
 * closing with scores missing asks first.
 */
import { useState } from 'react'
import { Button, ConfirmSheet } from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import type { ExamResponseDto } from '@aibrains/shared-types'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import { useTransitionExamStatus } from '../../../hooks/useExams'
import { closesEarly, overrideReasonProblem, transitionRefusal } from '../../../lib/exams/transition-guards'
import { useAcademicsI18n } from '../../../lib/i18n'
import { EarlyCloseReason } from '../detail/EarlyCloseReason'

export function CloseScoring({ exam, ctx, label, variant = 'gray', className, asked = false, off = false, onDone }: { exam: ExamResponseDto; ctx: ExamsContext; label?: string; variant?: 'gray' | 'filled'; className?: string; asked?: boolean; off?: boolean; onDone?: () => void }) {
  const { t, formatNumber } = useAcademicsI18n()
  const transition = useTransitionExamStatus()
  const [ask, setAsk] = useState<'close' | 'missing' | null>(null)
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const [refusedEarly, setRefusedEarly] = useState(false)
  const [left, setLeft] = useState(0)
  const early = closesEarly(exam, ctx.today) || refusedEarly

  const done = () => {
    setAsk(null)
    onDone?.()
    setReason('')
    setTried(false)
    setRefusedEarly(false)
  }
  const close = (acknowledgeMissingMarks: boolean) => {
    if (early && overrideReasonProblem(reason)) {
      setTried(true)
      setAsk('close')
      return
    }
    transition.mutate(
      { examId: exam.examId, schoolId: exam.schoolId, targetStatus: 'closed', ...(early && { overrideReason: reason.trim() }), ...(acknowledgeMissingMarks && { acknowledgeMissingMarks }) },
      {
        onSuccess: done,
        onError: (error) => {
          const refusal = transitionRefusal(error)
          if (refusal?.kind === 'closeEarly') {
            setRefusedEarly(true)
            setAsk('close')
          }
          if (refusal?.kind === 'missingMarks') {
            setLeft(refusal.marksLeft ?? 0)
            setAsk('missing')
          }
        },
      },
    )
  }

  return (
    <>
      <Button variant={variant} className={className} disabled={off} onClick={() => setAsk('close')}>{label ?? t('examCheck.close')}</Button>
      <ConfirmSheet
        open={ask === 'close' || (asked && !ask)}
        tone="danger"
        title={t('examModule.confirm.in_progress_closed.title')}
        body={
          <>
            {t('examModule.confirm.in_progress_closed.body')}
            {early ? <EarlyCloseReason endLabel={formatSchoolDate(exam.endDate, 'medium', { calendar: ctx.calendar, language: ctx.lang })} value={reason} onChange={setReason} showError={tried} refused={refusedEarly} disabled={transition.isPending} /> : null}
          </>
        }
        confirmLabel={t('examModule.confirm.in_progress_closed.cta')}
        cancelLabel={t('examModule.confirm.cancel')}
        busy={transition.isPending || off}
        onConfirm={() => close(false)}
        onCancel={done}
      />
      <ConfirmSheet
        open={ask === 'missing'}
        tone="danger"
        title={t('examModule.confirm.missingMarks.title')}
        body={t('examModule.confirm.missingMarks.body', { left: formatNumber(left) })}
        confirmLabel={t('examModule.confirm.missingMarks.ctaClose')}
        cancelLabel={t('examModule.confirm.cancel')}
        busy={transition.isPending || off}
        onConfirm={() => close(true)}
        onCancel={done}
      />
    </>
  )
}
