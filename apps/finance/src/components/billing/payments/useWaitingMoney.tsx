/**
 * Deciding the refunds and voids that wait: the principal approves or
 * declines, the person who asked withdraws. The server says who may do which
 * (`useMoneyApprovals`); offline nothing is sent.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useOnlineStatus } from '@edforge/ui'
import { useApproveMoneyRequest, useApproveRefund, useDeclineMoneyRequest, useDeclineRefund, useMoneyApprovals, useWithdrawMoneyRequest, useWithdrawRefund } from '@edforge/finance-services'
import type { WaitingMoney } from '../../../lib/finance'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { showErrorToast } from '../../../lib/requestIdToast'
import { DeclineSheet } from '../receipt/RefundWaiting'

export function useWaitingMoney(schoolId: string, { on, decides, nameOf, money }: { on: boolean; decides: boolean; nameOf: (userId: string) => string; money: (amount: number) => string }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`receiptPage.${key}`, o)
  const online = useOnlineStatus()
  const approvals = useMoneyApprovals(on ? schoolId : undefined)
  const approveRefund = useApproveRefund(schoolId)
  const approveVoid = useApproveMoneyRequest(schoolId)
  const declineRefund = useDeclineRefund(schoolId)
  const declineVoid = useDeclineMoneyRequest(schoolId)
  const withdrawRefund = useWithdrawRefund(schoolId)
  const withdrawVoid = useWithdrawMoneyRequest(schoolId)
  const [declining, setDeclining] = useState<WaitingMoney | null>(null)
  const busy = [approveRefund, approveVoid, declineRefund, declineVoid, withdrawRefund, withdrawVoid].some((m) => m.isPending)

  const send = async (act: () => Promise<unknown>, done: string, failed: string) => {
    try {
      await act()
      toast.success(done)
      setDeclining(null)
    } catch (err) {
      showErrorToast(financeErrorMessage(err, t) ?? failed, err)
    }
  }
  const whenOnline = (act: () => void) => () => (online ? act() : void toast(t('paymentsPage.waitOnline')))

  const offered = (w: WaitingMoney) => {
    const mine = !!approvals.data?.items.find((a) => a.id === w.id)?.canWithdraw
    const refund = w.what === 'refund'
    return {
      mine,
      approve: decides && !mine ? whenOnline(() => void send(() => (refund ? approveRefund.mutateAsync({ refundId: w.id }) : approveVoid.mutateAsync({ requestId: w.id })), refund ? k('goesBack', { amount: money(w.amount) }) : t('paymentsList.voidSuccess'), refund ? k('approveFailed') : t('paymentsList.voidFailed'))) : undefined,
      decline: decides && !mine ? whenOnline(() => setDeclining(w)) : undefined,
      withdraw: mine ? whenOnline(() => void send(() => (refund ? withdrawRefund.mutateAsync({ refundId: w.id }) : withdrawVoid.mutateAsync({ requestId: w.id })), k('withdrawn'), k('withdrawFailed'))) : undefined,
    }
  }

  const asker = declining ? nameOf(declining.askedBy) : ''
  const dialog = (
    <DeclineSheet
      open={!!declining}
      title={declining ? t(declining.what === 'refund' ? 'receiptPage.declineTitle' : 'paymentsPage.waiting.declineVoidTitle', { amount: money(declining.amount) }) : ''}
      asker={asker}
      busy={busy}
      onCancel={() => setDeclining(null)}
      onConfirm={(reason) => {
        const w = declining
        if (w) void send(() => (w.what === 'refund' ? declineRefund.mutateAsync({ refundId: w.id, reason }) : declineVoid.mutateAsync({ requestId: w.id, reason })), k('declined', { name: asker }), w.what === 'refund' ? k('declineFailed') : t('paymentsPage.waiting.declineVoidFailed'))
      }}
    />
  )
  return { offered, busy, dialog }
}
