/**
 * Void, refund and bulk receipt PDFs, shared by the quick look and the
 * selection bar. Void applies to completed payments only, refund to
 * completed or part-refunded ones, as before; `dialogs` renders what is open.
 * A refund from the list goes through the same sheet as the receipt, so an
 * accountant's refund is a request the principal approves.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useVoidPayment } from '@edforge/finance-services'
import type { Payment } from '@edforge/types'
import { useIsConcessionApprover } from '@edforge/abac'
import { useCurrency } from '@edforge/types/use-currency'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { VoidReceiptAlert } from '../payments/VoidReceiptAlert'
import { RefundSheet } from '../payments/RefundSheet'
import { refundTargetsOf } from '../payments/refund-targets'
import { paymentStudentLine } from '../../../lib/payment-targets'
import { BulkReceiptPdfExportDrawer } from '../BulkReceiptPdfExportDrawer'

export const canVoid = (p: Pick<Payment, 'status'>) => p.status === 'completed'
export const canRefund = (p: Pick<Payment, 'status'>) => p.status === 'completed' || p.status === 'partially_refunded'

export function usePaymentActions(schoolId: string) {
  const { t, i18n } = useTranslation('payments')
  const { format, formatWhole } = useCurrency(useFinanceSettings(), { platformLanguage: i18n.language })
  const voidMutation = useVoidPayment(schoolId)
  // The principal and an admin refund; anyone else asks them (Shoaib, 17 Dec).
  const proposesRefund = !useIsConcessionApprover(schoolId)
  const [voidTarget, setVoidTarget] = useState<Payment | null>(null)
  const [refundTarget, setRefundTarget] = useState<Payment | null>(null)
  const [pdfTarget, setPdfTarget] = useState<Payment[] | null>(null)
  const [afterBulk, setAfterBulk] = useState<(() => void) | null>(null)

  const confirmVoid = async (reason: string) => {
    if (!voidTarget) return
    try {
      await voidMutation.mutateAsync({ paymentId: voidTarget.id, data: { reason } })
      toast.success(t('paymentsList.voidSuccess'))
      setVoidTarget(null)
    } catch (err) {
      toast.error(financeErrorMessage(err, t) ?? t('paymentsList.voidFailed'))
    }
  }

  const dialogs = (
    <>
      <VoidReceiptAlert payment={voidTarget} busy={voidMutation.isPending} format={(n) => (Number.isInteger(n) ? formatWhole(n) : format(n))} onConfirm={(reason) => void confirmVoid(reason)} onCancel={() => setVoidTarget(null)} />
      {refundTarget && (
        <RefundSheet
          payment={refundTarget}
          schoolId={schoolId}
          receiptNumber={refundTarget.receiptNumber ?? ''}
          studentName={paymentStudentLine(refundTarget, t) ?? ''}
          payer={refundTarget.payerName || paymentStudentLine(refundTarget, t) || ''}
          targets={refundTargetsOf(refundTarget)}
          proposes={proposesRefund}
          money={formatWhole}
          onDone={(message) => {
            toast.success(message)
            setRefundTarget(null)
          }}
          onClose={() => setRefundTarget(null)}
        />
      )}
      <BulkReceiptPdfExportDrawer open={!!pdfTarget} onClose={() => setPdfTarget(null)} onComplete={() => afterBulk?.()} schoolId={schoolId} payments={pdfTarget ?? []} />
    </>
  )

  return {
    dialogs,
    proposesRefund,
    void: (p: Payment) => setVoidTarget(p),
    refund: (p: Payment) => setRefundTarget(p),
    exportPdfs: (rows: Payment[], done?: () => void) => {
      setAfterBulk(() => done ?? null)
      setPdfTarget(rows)
    },
  }
}
