/**
 * BulkSendReceiptsDrawer — D1 of the finance async-job framework.
 *
 * Backs the `Send receipt` bulk action on the Payments table (closes
 * #230). Posts to /finance/schools/:schoolId/payments/bulk-send-receipt
 * which returns 202 + jobId; the drawer then polls until the job ends.
 *
 * Eligibility: receipts can only be sent for completed payments that
 * actually have a receipt number — refunded/cancelled/failed/no-receipt
 * rows surface as skipped with a one-line reason. The split is the same
 * filter the per-row receipt download applies.
 */

import { useEffect, useMemo, useState } from 'react'
import { Loader2, Mail, Receipt } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import {
  useAsyncBulkJob,
  useBulkSendReceipts,
  type BulkSendReceiptDto,
} from '@edforge/finance-services'
import type { Payment } from '@edforge/types'
import { AsyncJobProgress } from './AsyncJobProgress'
import { FinanceDrawerShell } from '../shared/FinanceDrawerShell'
import {
  formatAsyncJobToast,
  formatChannelLabel,
  formatKnownSkipReason,
} from './async-job-i18n'

export interface BulkSendReceiptsDrawerProps {
  open: boolean
  onClose: () => void
  payments: Payment[]
  schoolId: string
  onComplete: () => void
}

/**
 * Pure eligibility helper — exported for unit testing.
 * Mirrors the per-row receipt download guard: only completed payments
 * with a receipt number have a PDF to dispatch.
 */
export function splitEligibleReceipts(
  payments: Payment[],
): { eligible: Payment[]; skipped: Array<{ payment: Payment; reason: string }> } {
  const eligible: Payment[] = []
  const skipped: Array<{ payment: Payment; reason: string }> = []
  for (const p of payments) {
    if (p.status !== 'completed') {
      skipped.push({ payment: p, reason: `not completed (${p.status})` })
    } else if (!p.receiptNumber) {
      skipped.push({ payment: p, reason: 'no receipt number' })
    } else {
      eligible.push(p)
    }
  }
  return { eligible, skipped }
}

export function BulkSendReceiptsDrawer({
  open,
  onClose,
  payments,
  schoolId,
  onComplete,
}: BulkSendReceiptsDrawerProps) {
  const { t } = useTranslation('payments')
  const [channel, setChannel] = useState<BulkSendReceiptDto['channel']>('email')
  const [jobId, setJobId] = useState<string | null>(null)

  const start = useBulkSendReceipts(schoolId)
  const job = useAsyncBulkJob(schoolId, 'payments', jobId)

  const { eligible, skipped } = useMemo(() => splitEligibleReceipts(payments), [payments])

  const isWorking = start.isPending || (!!jobId && job.data?.status !== 'succeeded' && job.data?.status !== 'failed')

  useEffect(() => {
    if (!job.data) return
    if (job.data.status === 'succeeded') {
      const result = formatAsyncJobToast(
        t,
        'receipts',
        job.data.succeeded,
        job.data.skipped,
        job.data.failed,
      )
      toast[result.tone](result.message)
      onComplete()
    } else if (job.data.status === 'failed') {
      toast.error(job.data.error ?? t('asyncJobs.receipts.jobFailed'))
    }
  }, [job.data, onComplete, t])

  const handleClose = () => {
    if (isWorking) return
    setJobId(null)
    setChannel('email')
    start.reset()
    onClose()
  }

  const handleApply = async () => {
    if (eligible.length === 0) return
    try {
      const ack = await start.mutateAsync({
        paymentIds: eligible.map((p) => p.id),
        channel,
      })
      setJobId(ack.jobId)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('asyncJobs.receipts.failedToStart'))
    }
  }

  const canApply = !isWorking && eligible.length > 0 && !jobId
  const showProgress = !!jobId

  return (
    <FinanceDrawerShell
      open={open}
      onClose={handleClose}
      title={t('asyncJobs.receipts.title')}
      subtitle={t('asyncJobs.common.selected.payments', { count: payments.length })}
      icon={<Receipt className="h-5 w-5" />}
      tone="info"
      size="xl"
      closeDisabled={isWorking}
      footer={
        <>
          <button
            type="button"
            onClick={handleClose}
            disabled={isWorking}
            className="px-4 py-2 text-sm font-medium text-[rgb(var(--text-secondary))] bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary))] rounded-lg hover:bg-[rgb(var(--background-secondary))] transition-colors disabled:opacity-50"
          >
            {jobId && (job.data?.status === 'succeeded' || job.data?.status === 'failed') ? t('actions.close') : t('actions.cancel')}
          </button>
          {!jobId && (
            <button
              type="button"
              onClick={handleApply}
              disabled={!canApply}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--action-primary-fg))] bg-[rgb(var(--action-primary-bg))] rounded-lg hover:brightness-95 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
            >
              {start.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('asyncJobs.common.starting')}
                </>
              ) : (
                <>
                  <Mail className="w-4 h-4" />
                  {t('asyncJobs.receipts.send', { count: eligible.length })}
                </>
              )}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {showProgress ? (
          <AsyncJobProgress job={job.data} verbingNoun={t('asyncJobs.receipts.progress')} />
        ) : (
          <section>
            <label className="block text-sm font-medium text-[rgb(var(--text-primary))] mb-2">
              {t('asyncJobs.common.channel')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['email', 'sms', 'both'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChannel(c)}
                  className={`px-3 py-2 text-sm font-medium border rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)] ${
                    channel === c
                      ? 'bg-[rgb(var(--action-primary-bg)/0.12)] border-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-bg))]'
                      : 'bg-[rgb(var(--background-primary))] border-[rgb(var(--border-primary))] text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-secondary))]'
                  }`}
                >
                  {formatChannelLabel(t, c)}
                </button>
              ))}
            </div>
          </section>
        )}

        <section>
          <h3 className="text-sm font-medium text-[rgb(var(--text-primary))] mb-2">
            {t('asyncJobs.receipts.willSend', { count: eligible.length })}
          </h3>
          {eligible.length === 0 ? (
            <p className="text-sm text-[rgb(var(--text-tertiary))]">
              {t('asyncJobs.receipts.noneEligible')}
            </p>
          ) : (
            <ul className="space-y-1 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-tertiary)/0.4)] p-2 max-h-40 overflow-y-auto">
              {eligible.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-2 py-1 text-sm"
                >
                  <span className="text-[rgb(var(--text-primary))] truncate">
                    {p.studentName ?? t('asyncJobs.common.unknownStudent')}
                  </span>
                  <span className="text-xs text-[rgb(var(--text-tertiary))] font-mono flex-shrink-0">
                    {p.receiptNumber}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {skipped.length > 0 && (
          <section>
            <h3 className="text-sm font-medium text-[rgb(var(--text-tertiary))] mb-2">
              {t('asyncJobs.common.willSkip', { count: skipped.length })}
            </h3>
            <ul className="space-y-1 rounded-lg border border-dashed border-[rgb(var(--border-primary))] bg-[rgb(var(--background-tertiary)/0.2)] p-2 max-h-40 overflow-y-auto">
              {skipped.map(({ payment, reason }) => (
                <li
                  key={payment.id}
                  className="flex items-center justify-between gap-2 px-2 py-1 text-sm"
                >
                  <span className="text-[rgb(var(--text-secondary))] truncate">
                    {payment.studentName ?? t('asyncJobs.common.unknownStudent')}
                  </span>
                  <span className="text-xs text-[rgb(var(--text-tertiary))] flex-shrink-0">
                    {formatKnownSkipReason(t, reason)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </FinanceDrawerShell>
  )
}
