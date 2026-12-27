/**
 * Taking back a waiting request: one question, and what happened when it
 * couldn't be done. If it was decided in the meantime, the box says so and the
 * row behind it shows the answer.
 */
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { leaveKeys } from '@edforge/api-client/hooks'
import { Trans, useTranslation } from '@edforge/i18n'
import { ConfirmSheet, useHigToast, useOnlineStatus } from '@edforge/ui'
import { useAskLeave } from '../../hooks/useAskLeave'
import type { LeaveRow } from '../../lib/people'
import { useLeaveWords } from './leave-words'

type Step = 'ask' | 'saving' | 'failed' | { decided: LeaveRequestResponseDto }

export function TakeBackLeave({ row, staffId, principal, onClose }: { row: LeaveRow; staffId: string; principal: string; onClose: () => void }) {
  const { t } = useTranslation('people')
  const { n, type, range } = useLeaveWords()
  const toast = useHigToast()
  const online = useOnlineStatus()
  const client = useQueryClient()
  const { takeBack } = useAskLeave(staffId)
  const [step, setStep] = useState<Step>('ask')
  const what = `${type(row)} · ${range(row)}`

  /** The request as the server has it now, or undefined when that can't be read. */
  const read = async () => {
    const queryKey = leaveKeys.person(staffId)
    try {
      await client.refetchQueries({ queryKey }, { throwOnError: true })
    } catch {
      return undefined
    }
    return client.getQueryData<LeaveRequestResponseDto[]>(queryKey)?.find((l) => l.leaveId === row.leave.leaveId)
  }
  const decided = (l: LeaveRequestResponseDto | undefined) => (l && l.status !== 'pending' ? { decided: l } : undefined)

  const send = async () => {
    setStep('saving')
    // Read first: the server stops a cancel of an approved request only for some roles.
    const before = decided(await read())
    if (before) return setStep(before)
    try {
      await takeBack(row.leave.leaveId, t('leaveBoard.ask.undoReason'))
      toast({ message: t('leaveBoard.ask.undone', { name: principal }) })
      onClose()
    } catch {
      setStep(decided(await read()) ?? 'failed')
    }
  }

  if (typeof step === 'object') {
    const approved = step.decided.status === 'approved'
    const name = step.decided.approvedByName ?? principal
    return (
      <ConfirmSheet
        open
        tone="neutral"
        title={t(approved ? 'leaveBoard.my.lateApproved' : 'leaveBoard.my.lateDecided')}
        body={t(approved ? 'leaveBoard.my.lateApprovedBody' : 'leaveBoard.my.lateDecidedBody', { name, what })}
        cancelLabel={t('leaveBoard.ask.close')}
        onCancel={onClose}
      />
    )
  }
  return (
    <ConfirmSheet
      open
      tone="neutral"
      title={t('leaveBoard.my.takeBackTitle')}
      body={<Trans t={t} i18nKey="leaveBoard.my.takeBackBody" count={row.days} values={{ what, n: n(row.days), name: principal }} components={{ b: <b /> }} />}
      error={step === 'failed' && <><b>{t('leaveBoard.my.takeBackFailed')}</b> {t('leaveBoard.my.takeBackFailedRest', { name: principal })}</>}
      cancelLabel={t('leaveBoard.my.keep')}
      confirmLabel={t(step === 'failed' ? 'leaveBoard.ask.again' : 'leaveBoard.my.takeItBack')}
      busy={step === 'saving'}
      confirmDisabled={!online}
      onConfirm={() => void send()}
      onCancel={onClose}
    />
  )
}
