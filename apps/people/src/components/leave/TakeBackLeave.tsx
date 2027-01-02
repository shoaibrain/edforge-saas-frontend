/**
 * Taking back a waiting request: one question, and what happened when it
 * couldn't be done. If it was decided in the meantime, the box says so and the
 * row behind it shows the answer. It claims only what was read back.
 */
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { isUnansweredWrite, readApiError } from '@edforge/api-client/errors'
import { leaveKeys } from '@edforge/api-client/hooks'
import { Trans, useTranslation } from '@edforge/i18n'
import { ConfirmSheet, useHigToast, useOnlineStatus } from '@edforge/ui'
import { useAskLeave } from '../../hooks/useAskLeave'
import type { LeaveRow } from '../../lib/people'
import { useLeaveWords } from './leave-words'

/** unread: nothing was sent. refused: not saved, state unread. unknown: sent, and nobody can say. */
type Failure = 'waiting' | 'unread' | 'refused' | 'unknown'
type Step = 'ask' | 'saving' | { failed: Failure } | { decided: LeaveRequestResponseDto }

/** The server may have the write: no answer at all, or one that doesn't say what happened. */
function mayHaveSaved(error: unknown) {
  const status = readApiError(error).status
  return isUnansweredWrite(error) || status === 408 || (status ?? 0) >= 500
}

export function TakeBackLeave({ row, staffId, principal, onClose }: { row: LeaveRow; staffId: string; principal: string; onClose: () => void }) {
  const { t } = useTranslation('people')
  const { n, type, range } = useLeaveWords()
  const toast = useHigToast()
  const online = useOnlineStatus()
  const client = useQueryClient()
  const { takeBack } = useAskLeave(staffId)
  const [step, setStep] = useState<Step>('ask')
  const what = `${type(row)} · ${range(row)}`

  /** This box has sent a cancel, so a cancelled request is the person's own. */
  const sent = useRef(false)
  const queryKey = leaveKeys.person(staffId)

  /** The request as the server has it now, or undefined when that can't be read. */
  const read = async () => {
    try {
      await client.refetchQueries({ queryKey }, { throwOnError: true })
    } catch {
      return undefined
    }
    return client.getQueryData<LeaveRequestResponseDto[]>(queryKey)?.find((l) => l.leaveId === row.leave.leaveId)
  }
  const done = () => {
    toast({ message: t('leaveBoard.ask.undone', { name: principal }) })
    onClose()
  }
  /** Settles the box when the request is no longer waiting. */
  const settled = (l: LeaveRequestResponseDto) => {
    if (l.status === 'pending') return false
    if (l.status === 'cancelled' && sent.current) done()
    else setStep({ decided: l })
    return true
  }

  const send = async () => {
    setStep('saving')
    // Read first, and send nothing unread: the server stops a cancel of an approved request only for some roles.
    const before = await read()
    if (!before) return setStep({ failed: sent.current ? 'unknown' : 'unread' })
    if (settled(before)) return
    sent.current = true
    try {
      const saved = await takeBack(row.leave.leaveId, t('leaveBoard.ask.undoReason'))
      // Held here too, so the row loses its button even when the refresh that follows fails.
      client.setQueryData<LeaveRequestResponseDto[]>(queryKey, (list) => list?.map((l) => (l.leaveId === saved.leaveId ? saved : l)))
      done()
    } catch (error) {
      const after = await read()
      if (!after) setStep({ failed: mayHaveSaved(error) ? 'unknown' : 'refused' })
      else if (!settled(after)) setStep({ failed: 'waiting' })
    }
  }

  const failure = typeof step === 'object' && 'failed' in step ? step.failed : undefined
  const why = (f: Failure) => {
    if (f === 'unknown') return t('common:unanswered')
    const more = f === 'waiting' ? t('leaveBoard.my.takeBackFailedRest', { name: principal }) : f === 'unread' ? t('leaveBoard.my.takeBackUnread') : ''
    return <><b>{t('leaveBoard.my.takeBackFailed')}</b> {more}</>
  }

  if (typeof step === 'object' && 'decided' in step) {
    const approved = step.decided.status === 'approved'
    const approver = step.decided.approvedByName
    const bodyKey = !approved ? 'leaveBoard.my.lateDecidedBody' : approver ? 'leaveBoard.my.lateApprovedBody' : 'leaveBoard.my.lateApprovedUnnamedBody'
    return (
      <ConfirmSheet
        open
        tone="neutral"
        title={t(approved ? 'leaveBoard.my.lateApproved' : 'leaveBoard.my.lateDecided')}
        body={t(bodyKey, { name: approver ?? principal, what })}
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
      error={failure && why(failure)}
      cancelLabel={t('leaveBoard.my.keep')}
      confirmLabel={t(failure ? 'leaveBoard.ask.again' : 'leaveBoard.my.takeItBack')}
      busy={step === 'saving'}
      confirmDisabled={!online}
      onConfirm={() => void send()}
      onCancel={onClose}
    />
  )
}
