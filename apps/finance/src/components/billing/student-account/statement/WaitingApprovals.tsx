/**
 * What waits for a second person on this account, at the top of the right
 * column (review screen "A student's account", state "waiting"): money only
 * drops or goes back with two people (Shoaib, 17 Dec). For whoever the server
 * says may decide (`canApprove` / `canDecline` on GET
 * /finance/schools/{id}/approvals) the card carries Approve, filled, and
 * Decline; everyone else reads who it waits for. Each button posts exactly
 * the route the item names.
 *
 * Kinds: refunds asked for this student. Agreements (payment plans) belong to
 * the plan card. Credit notes have no proposal in the API yet (shared-types
 * 0.127.0), so the design's "Credit note waits for …" card cannot be drawn.
 */
import { useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Button, Textarea, useOnlineStatus } from '@edforge/ui'
import type { FinanceApprovalItem } from '@aibrains/shared-types'
import { useFinanceApprovalAction, useFinanceApprovals, useUserDisplayNames } from '@edforge/finance-services'
import { financeErrorMessage } from '../../../../lib/finance-error-messages'

export function waitingFor(items: readonly FinanceApprovalItem[] | undefined, studentId: string): FinanceApprovalItem[] {
  return (items ?? []).filter((i) => i.kind === 'refund' && i.studentIds.includes(studentId))
}

export function WaitingApprovals({ schoolId, studentId, money, day }: { schoolId: string; studentId: string; money: (n: number) => string; day: (iso: string) => string }) {
  const approvals = useFinanceApprovals(schoolId)
  const items = waitingFor(approvals.data?.items, studentId)
  const names = useUserDisplayNames(items.map((i) => i.requestedBy))
  if (items.length === 0) return null
  return (
    <>
      {items.map((item) => (
        <WaitingCard key={item.id} schoolId={schoolId} item={item} by={names[item.requestedBy]} money={money} day={day} />
      ))}
    </>
  )
}

function WaitingCard({ schoolId, item, by, money, day }: { schoolId: string; item: FinanceApprovalItem; by?: string; money: (n: number) => string; day: (iso: string) => string }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountStatement.waiting.${key}`, o)
  const online = useOnlineStatus()
  const act = useFinanceApprovalAction(schoolId)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const decides = item.canApprove || item.canDecline
  const amount = item.amount !== undefined ? money(item.amount) : ''

  const run = async (action: 'approve' | 'decline') => {
    setError(null)
    try {
      await act.mutateAsync({ item, action, body: action === 'decline' ? { reason: reason.trim() } : {} })
      toast.success(action === 'approve' ? k('approved', { amount }) : k('declined'))
    } catch (err) {
      setError(financeErrorMessage(err, t) ?? k('failed'))
    }
  }

  return (
    <section aria-labelledby={`waiting-${item.id}`} className="rounded-2xl bg-[rgb(var(--background-secondary))] p-5">
      <h3 id={`waiting-${item.id}`} className="m-0 mb-3 text-lg font-semibold leading-[26px] text-[rgb(var(--text-primary))]">
        {decides ? k('titleYou') : k('title')}
      </h3>
      <p className="m-0 mb-1 text-[15px] leading-[22px] text-[rgb(var(--text-primary))]">
        <b>{k('refund', { amount })}</b> {item.summary}
      </p>
      <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{by ? k('askedBy', { name: by, date: day(item.requestedAt) }) : k('asked', { date: day(item.requestedAt) })}</p>
      {declining && (
        <Textarea aria-label={k('reason')} rows={2} maxLength={500} className="mt-3" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={k('reasonPlaceholder')} />
      )}
      {error && (
        <p role="alert" className="m-0 mt-2 text-sm text-[rgb(var(--state-danger-fg))]">
          {error}
        </p>
      )}
      {decides && (
        <div className="mt-3 flex flex-wrap gap-2">
          {item.canApprove && !declining && (
            <Button disabled={!online || act.isPending} onClick={() => void run('approve')}>
              {act.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
              {k('approve', { amount })}
            </Button>
          )}
          {item.canDecline &&
            (declining ? (
              <>
                <Button variant="secondary" disabled={!online || act.isPending || !reason.trim()} onClick={() => void run('decline')}>
                  {k('declineSend')}
                </Button>
                <Button variant="ghost" disabled={act.isPending} onClick={() => setDeclining(false)}>
                  {k('goBack')}
                </Button>
              </>
            ) : (
              <Button variant="ghost" disabled={!online || act.isPending} onClick={() => setDeclining(true)}>
                {k('decline')}
              </Button>
            ))}
        </div>
      )}
    </section>
  )
}
