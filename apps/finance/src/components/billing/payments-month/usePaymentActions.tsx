/**
 * Void, refund and bulk receipt PDFs, shared by the quick look and the
 * selection bar. Void applies to completed payments only, refund to
 * completed or part-refunded ones, as before; `dialogs` renders what is open.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useCreateRefund, useVoidPayment } from '@edforge/finance-services'
import type { CreateRefundDto, Payment } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { VoidReceiptAlert } from '../payments/VoidReceiptAlert'
import { RefundPaymentDialog } from '../payments/RefundPaymentDialog'
import { BulkReceiptPdfExportDrawer } from '../BulkReceiptPdfExportDrawer'

export const canVoid = (p: Pick<Payment, 'status'>) => p.status === 'completed'
export const canRefund = (p: Pick<Payment, 'status'>) => p.status === 'completed' || p.status === 'partially_refunded'

export function usePaymentActions(schoolId: string) {
  const { t, i18n } = useTranslation('payments')
  const { format, formatWhole } = useCurrency(useFinanceSettings(), { platformLanguage: i18n.language })
  const voidMutation = useVoidPayment(schoolId)
  const refundMutation = useCreateRefund(schoolId)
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

  const confirmRefund = async (data: CreateRefundDto) => {
    if (!refundTarget) return
    // A refusal is explained inside the dialog, which stays open.
    await refundMutation.mutateAsync({ paymentId: refundTarget.id, data })
    toast.success(t('paymentsList.refundSuccess'))
    setRefundTarget(null)
  }

  const dialogs = (
    <>
      <VoidReceiptAlert payment={voidTarget} busy={voidMutation.isPending} format={(n) => (Number.isInteger(n) ? formatWhole(n) : format(n))} onConfirm={(reason) => void confirmVoid(reason)} onCancel={() => setVoidTarget(null)} />
      {refundTarget && (
        <RefundPaymentDialog payment={refundTarget} schoolId={schoolId} isPending={refundMutation.isPending} onConfirm={confirmRefund} onCancel={() => setRefundTarget(null)} />
      )}
      <BulkReceiptPdfExportDrawer open={!!pdfTarget} onClose={() => setPdfTarget(null)} onComplete={() => afterBulk?.()} schoolId={schoolId} payments={pdfTarget ?? []} />
    </>
  )

  return {
    dialogs,
    void: (p: Payment) => setVoidTarget(p),
    refund: (p: Payment) => setRefundTarget(p),
    exportPdfs: (rows: Payment[], done?: () => void) => {
      setAfterBulk(() => done ?? null)
      setPdfTarget(rows)
    },
  }
}
