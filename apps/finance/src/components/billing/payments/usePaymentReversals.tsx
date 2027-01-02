/**
 * Voiding and refunding from the Payments list, under the same money rules as
 * the receipt (`lib/money/rights.ts`): do it, ask the principal, or no button
 * at all. `dialogs` draws what is open.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useOnlineStatus } from '@edforge/ui'
import { useAskForMoneyChange, useAskForRefund, useCreateRefund, useVoidPayment } from '@edforge/finance-services'
import type { CreateRefundDto, Payment } from '@edforge/types'
import { decides, reversalRight, type FinancePersona, type Reversal } from '../../../lib/money/rights'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { showErrorToast } from '../../../lib/requestIdToast'
import { paymentShareRows } from '../receipt/receipt-shares'
import { RefundPaymentDialog } from './RefundPaymentDialog'
import { VoidReceiptAlert } from './VoidReceiptAlert'

export const canRefund = (p: Pick<Payment, 'status'>) => p.status === 'completed' || p.status === 'partially_refunded'

type Mode = 'do' | 'ask'
interface Open {
  payment: Payment
  mode: Mode
}

export interface ReversalRules {
  personas: readonly FinancePersona[]
  /** `finMoneyApprovals`. */
  rulesOn: boolean
  /** The server takes requests. */
  askLive: boolean
  approver: string
  money: (amount: number) => string
}

export function usePaymentReversals(schoolId: string, { personas, rulesOn, askLive, approver, money }: ReversalRules) {
  const { t } = useTranslation('payments')
  const online = useOnlineStatus()
  const voidNow = useVoidPayment(schoolId)
  const refundNow = useCreateRefund(schoolId)
  const askRefund = useAskForRefund(schoolId)
  const askChange = useAskForMoneyChange(schoolId)
  const [voiding, setVoiding] = useState<Open | null>(null)
  const [refunding, setRefunding] = useState<Open | null>(null)

  const modeOf = (action: Reversal): Mode | null => {
    const right = reversalRight(personas, action, rulesOn)
    return right === 'do' || decides(right) ? 'do' : right === 'ask' && askLive ? 'ask' : null
  }
  const start = (open: (o: Open) => void, payment: Payment, mode: Mode) => () => open({ payment, mode })

  /** What this person may do to a payment nobody has asked about yet. */
  const offered = (payment: Payment, tookToday: boolean) => {
    const refund = canRefund(payment) ? modeOf('refund') : null
    const undo = payment.status === 'completed' ? modeOf(tookToday ? 'void-payment-same-day' : 'void-payment-after-close') : null
    return {
      refund: refund && { asks: refund === 'ask', onPress: start(setRefunding, payment, refund) },
      undo: undo && { asks: undo === 'ask', onPress: start(setVoiding, payment, undo) },
    }
  }

  const confirmVoid = async (reason: string) => {
    if (!voiding) return
    const { payment, mode } = voiding
    try {
      await (mode === 'ask' ? askChange.mutateAsync({ kind: 'payment_void', paymentId: payment.id, reason }) : voidNow.mutateAsync({ paymentId: payment.id, data: { reason } }))
      setVoiding(null)
      toast.success(mode === 'ask' ? t('receiptPage.sent', { name: approver }) : t('paymentsList.voidSuccess'))
    } catch (err) {
      showErrorToast(financeErrorMessage(err, t) ?? t('paymentsList.voidFailed'), err)
    }
  }
  const confirmRefund = async (data: CreateRefundDto) => {
    if (!refunding) return
    const { payment, mode } = refunding
    // A refusal is explained inside the dialog, which stays open.
    if (mode === 'ask') {
      const shares = paymentShareRows(payment)
      await askRefund.mutateAsync({ paymentId: payment.id, invoiceId: (shares.length === 1 && shares[0].invoiceId) || '', amount: data.amount, reason: data.reason })
    } else await refundNow.mutateAsync({ paymentId: payment.id, data })
    toast.success(mode === 'ask' ? t('receiptPage.sent', { name: approver }) : t('paymentsList.refundSuccess'))
    setRefunding(null)
  }

  const dialogs = (
    <>
      <VoidReceiptAlert
        payment={voiding?.payment ?? null}
        receiptNumber={voiding?.payment.receiptNumber ?? undefined}
        studentName={voiding?.payment.studentName ?? undefined}
        ask={voiding?.mode === 'ask' ? approver : undefined}
        busy={voidNow.isPending || askChange.isPending}
        offline={online ? undefined : t('paymentsPage.offline.reverse')}
        format={money}
        onCancel={() => setVoiding(null)}
        onConfirm={(reason) => void confirmVoid(reason)}
      />
      {refunding && (
        <RefundPaymentDialog
          payment={refunding.payment}
          schoolId={schoolId}
          ask={refunding.mode === 'ask'}
          approver={approver}
          offline={online ? undefined : t('paymentsPage.offline.reverse')}
          isPending={refundNow.isPending || askRefund.isPending}
          onCancel={() => setRefunding(null)}
          onConfirm={confirmRefund}
        />
      )}
    </>
  )
  return { offered, dialogs }
}
