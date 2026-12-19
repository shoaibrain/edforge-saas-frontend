/**
 * A refund someone asked for on this payment, still waiting for approval
 * (F-4b). The one who asks reads that it waits and to hand nothing back. The
 * principal or an admin reads the ask and decides it here: Approve is the
 * card's one filled step, Decline asks why. Whether the viewer may decide is
 * the server's word (`canApprove` / `canDecline` on the school's approvals),
 * and the decision goes to the route that item names. While the approvals
 * read has not answered, or names no such item, the ask shows read-only.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Button, Textarea, cn, focusRing } from '@edforge/ui'
import { useDecideRefund, useFinanceApprovals } from '@edforge/finance-services'
import type { FinanceApprovalItem, RefundRequest } from '@aibrains/shared-types'
import { financeErrorMessage } from '../../../lib/finance-error-messages'

const PLAIN = cn('inline-flex min-h-10 touch:min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-text-primary hover:bg-background-tertiary disabled:opacity-50', focusRing)
const DANGER = cn('inline-flex min-h-10 touch:min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-state-danger-fg hover:bg-state-danger-bg disabled:opacity-50', focusRing)
const BOX = 'm-0 mt-4 rounded-xl bg-state-warning-bg px-3 py-2 text-sm text-text-primary'

export interface WaitingRefundProps {
  schoolId: string
  waiting: readonly RefundRequest[]
  money: (amount: number) => string
  /** The viewer asks for refunds rather than approving them. */
  proposes: boolean
}

export function WaitingRefund({ schoolId, waiting, money, proposes }: WaitingRefundProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsTable.quick.${key}`, o)
  const approvals = useFinanceApprovals(schoolId, !proposes && waiting.length > 0)
  if (waiting.length === 0) return null
  if (proposes) {
    const amount = waiting.reduce((sum, r) => sum + r.amount, 0)
    return (
      <p role="status" className={BOX}>
        {k('refundWaiting', { amount: money(amount) })}
      </p>
    )
  }
  const items = approvals.data?.items ?? []
  return (
    <>
      {waiting.map((r) => (
        <Ask key={r.id} schoolId={schoolId} request={r} item={items.find((i) => i.kind === 'refund' && i.id === r.id)} money={money} k={k} t={t} />
      ))}
    </>
  )
}

function Ask({
  schoolId,
  request: r,
  item,
  money,
  k,
  t,
}: {
  schoolId: string
  request: RefundRequest
  item: FinanceApprovalItem | undefined
  money: (amount: number) => string
  k: (key: string, o?: Record<string, unknown>) => string
  t: (key: string) => string
}) {
  const decide = useDecideRefund(schoolId)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const canApprove = item?.canApprove === true
  const canDecline = item?.canDecline === true
  const reasonId = `decline-refund-${r.id}`

  const run = async (action: 'approve' | 'decline') => {
    if (!item) return
    try {
      await decide.mutateAsync(action === 'approve' ? { item, action } : { item, action, reason: reason.trim() })
      toast.success(k(action === 'approve' ? 'refundApproved' : 'refundDeclined', { amount: money(r.amount) }))
    } catch (err) {
      toast.error(financeErrorMessage(err, t) ?? k('decideFailed'))
    }
  }

  return (
    <div className={BOX}>
      <p className="m-0 font-semibold">{k(canApprove || canDecline ? 'refundAsk' : 'refundAskOther', { amount: money(r.amount) })}</p>
      {r.reason && <p className="m-0 mt-0.5 text-text-secondary">{k('refundWhy', { reason: r.reason })}</p>}
      {(canApprove || canDecline) && !declining && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {canApprove && (
            <Button onClick={() => void run('approve')} isLoading={decide.isPending} disabled={decide.isPending}>
              {k('approveRefund')}
            </Button>
          )}
          {canDecline && (
            <button type="button" onClick={() => setDeclining(true)} disabled={decide.isPending} className={PLAIN}>
              {k('declineRefund')}
            </button>
          )}
        </div>
      )}
      {declining && (
        <div className="mt-2.5">
          <label htmlFor={reasonId} className="mb-1 block text-sm font-medium text-text-primary">
            {k('declineWhy')}
          </label>
          <Textarea id={reasonId} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => void run('decline')} disabled={decide.isPending || !reason.trim()} className={DANGER}>
              {k('declineConfirm')}
            </button>
            <button type="button" onClick={() => setDeclining(false)} disabled={decide.isPending} className={PLAIN}>
              {k('keepWaiting')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
