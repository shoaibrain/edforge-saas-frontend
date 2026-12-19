/**
 * A payment beside the list (F-4b). The accountant's card is the receipt:
 * when and how it came, the bills it paid, what the family owes now, Print
 * again and Share, and Refund and Void as plain danger words for a role that
 * may reverse money. A role that may only ask (Shoaib, 17 Dec) sees "Ask to
 * refund" and, once asked, the receipt waiting for the principal. The leader's card explains a reversal: the original
 * receipt, who took it, and how the money went back; a refund asked for on the
 * payment shows on both cards, and the principal or an admin decides it there.
 */
import { FileText, Printer, Share } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, QuickLookCard, QuickLookFacts, Quiet, SideAction, cn, focusRing } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useFamilySummary, useWaitingRefundRequests } from '@edforge/finance-services'
import { readPaymentTargets, type Payment } from '@edforge/types'
import { hasViewableReceipt } from '../../../lib/receipt-availability'
import { reversalOf } from './payment-rows'
import { happened, studentIdOf, type PaymentsSheetDeps } from './payments-sheet'
import { WaitingRefund } from './WaitingRefund'
import { canRefund, canVoid } from '../payments-month/usePaymentActions'

const HERO =
  // allow-arbitrary-spacing: the review's hero amount (`.f-hero`) is 40/44, above the type scale's 32px figure.
  'm-0 font-display text-[40px] font-bold leading-[44px] tracking-tight tabular-nums text-text-primary'

/** The amount as the hero: the currency small and quiet, the figure large. */
function HeroAmount({ text }: { text: string }) {
  const at = text.search(/\s/)
  const unit = at > 0 ? text.slice(0, at) : ''
  const figure = at > 0 ? text.slice(at + 1) : text
  return (
    <p className={HERO}>
      {unit && <small className="me-1 text-lg font-semibold tracking-normal text-text-secondary">{unit}</small>}
      {figure}
    </p>
  )
}

function Face({ p, name }: { p: Payment; name: string }) {
  return <Avatar name={name} src={studentIdOf(p) ? personPicture('student', studentIdOf(p)!) : undefined} decorative className="h-14 w-14 flex-none text-lg" />
}

const DANGER_WORDS = cn('inline-flex min-h-10 touch:min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-state-danger-fg hover:bg-state-danger-bg', focusRing)
// Asking moves no money, so it reads as a plain action, not a danger word.
const ASK_WORDS = cn('inline-flex min-h-10 touch:min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-text-primary hover:bg-background-tertiary', focusRing)
const GRAY = cn('inline-flex min-h-10 touch:min-h-11 items-center gap-2 rounded-xl bg-background-tertiary px-4 text-sm font-semibold text-text-primary hover:brightness-[.97] active:scale-[.96]', focusRing)

interface Common {
  payment: Payment
  deps: PaymentsSheetDeps
  onClose: () => void
}

export function AccountantQuickLook({
  payment: p,
  deps: d,
  onClose,
  schoolId,
  me,
  onPrint,
  onShare,
  onOpenReceipt,
  onOpenInvoice,
  onRefund,
  proposesRefund,
  onVoid,
}: Common & {
  schoolId: string
  me: string | undefined
  onPrint: () => void
  onShare: () => void
  onOpenReceipt: () => void
  onOpenInvoice: (invoiceId: string) => void
  /** Left out for a role that may not reverse money. */
  onRefund?: () => void
  /** The viewer asks the principal for a refund rather than making one. */
  proposesRefund?: boolean
  onVoid?: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsTable.${key}`, o)
  const family = useFamilySummary(schoolId, p.familyId)
  const name = d.name(p)
  const targets = (readPaymentTargets(p) ?? []).flatMap((x) => (x.kind === 'invoice' ? [{ invoiceId: x.invoiceId, invoiceNumber: x.invoiceNumber }] : []))
  const invoices = targets.length > 0 ? targets : p.invoiceId ? [{ invoiceId: p.invoiceId, invoiceNumber: p.invoiceNumber ?? '' }] : []
  const owes = family.data?.totals.openAmountDue
  // Nobody refunds over a waiting ask, whoever is looking.
  const waiting = useWaitingRefundRequests(onRefund ? schoolId : null, p.id).data ?? []
  const refund = onRefund && canRefund(p) && waiting.length === 0
  const voidable = onVoid && canVoid(p)
  const sub = [d.cls(p), p.receiptNumber ? k('quick.receiptNo', { receipt: p.receiptNumber }) : null].filter(Boolean).join(' · ')
  return (
    <QuickLookCard recordId={p.id} face={<Face p={p} name={name} />} title={name} sub={sub} onClose={onClose}>
      <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{k('quick.received', { time: d.time(p), method: d.method(p.gateway) })}</p>
      <HeroAmount text={d.money(p.amount)} />
      {p.payerName && <p className="m-0 mb-4 text-phone-footnote leading-4.5 text-text-secondary">{k('quick.from', { name: p.payerName })}</p>}
      <QuickLookFacts
        facts={[
          ...(invoices.length > 0
            ? [
                {
                  term: k('quick.paid'),
                  value: (
                    <span className="flex flex-wrap gap-x-2">
                      {invoices.map((inv) => (
                        <button key={inv.invoiceId} type="button" onClick={() => onOpenInvoice(inv.invoiceId)} className={cn('-my-1 inline-block rounded py-1 font-medium tabular-nums text-tint-ink hover:underline', focusRing)}>
                          {inv.invoiceNumber || inv.invoiceId}
                        </button>
                      ))}
                    </span>
                  ),
                },
              ]
            : []),
          ...(p.familyId && owes !== undefined
            ? [{ term: k('quick.owes'), value: owes > 0 ? <span className="tabular-nums">{d.money(owes)}</span> : <Quiet>{k('quick.owesNothing')}</Quiet> }]
            : []),
          ...(p.createdByName || p.paidBy ? [{ term: k('quick.receivedBy'), value: me && p.paidBy === me ? k('quick.you') : (p.createdByName ?? '') }] : []),
        ]}
      />
      <WaitingRefund schoolId={schoolId} waiting={waiting} money={d.money} proposes={!!proposesRefund} />
      <div className="mt-5 flex flex-wrap gap-2">
        {hasViewableReceipt(p) && (
          <button type="button" onClick={onPrint} className={GRAY}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            {k('quick.printAgain')}
          </button>
        )}
        <SideAction icon={<Share className="h-4 w-4" aria-hidden="true" />} onPress={onShare}>
          {k('quick.share')}
        </SideAction>
        {(refund || voidable) && (
          <>
            <span className="basis-full" aria-hidden="true" />
            {refund &&
              (proposesRefund ? (
                <button type="button" onClick={onRefund} className={ASK_WORDS} aria-describedby={`ask-refund-${p.id}`}>
                  {k('quick.askRefund')}
                </button>
              ) : (
                <button type="button" onClick={onRefund} className={DANGER_WORDS}>
                  {k('quick.refund')}
                </button>
              ))}
            {voidable && (
              <button type="button" onClick={onVoid} className={DANGER_WORDS}>
                {k('quick.void')}
              </button>
            )}
          </>
        )}
      </div>
      {refund && proposesRefund && (
        <p id={`ask-refund-${p.id}`} className="m-0 mt-1.5 text-phone-footnote leading-4.5 text-text-secondary">
          {k('quick.askRefundLine')}
        </p>
      )}
      <button type="button" onClick={onOpenReceipt} className={cn('mt-3.5 inline-flex rounded text-sm font-medium text-tint-ink hover:underline touch:min-h-11 touch:items-center', focusRing)}>
        {k('quick.open')}
      </button>
    </QuickLookCard>
  )
}

export function LeaderQuickLook({
  payment: p,
  deps: d,
  onClose,
  schoolId,
  proposesRefund,
  onOpenReceipt,
  onOpenStatement,
}: Common & {
  schoolId: string
  /** The viewer asks for refunds rather than approving them (a vice principal). */
  proposesRefund: boolean
  onOpenReceipt: () => void
  onOpenStatement?: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsTable.${key}`, o)
  const name = d.name(p)
  const r = reversalOf(p, d.timeZone)
  const h = happened(p, d)
  const method = d.method(p.gateway)
  const sameDay = r && d.day(r.on) === d.day(p.paidAt ?? p.createdAt)
  const waiting = useWaitingRefundRequests(schoolId, p.id).data ?? []
  const back = !r ? null : r.kind === 'void' ? (p.gateway === 'cash' ? k('quick.drawerUntouched') : k('quick.nothingBack')) : sameDay ? k('quick.backBySameDay', { method }) : k('quick.backBy', { method })
  return (
    <QuickLookCard
      recordId={p.id}
      face={<Face p={p} name={name} />}
      title={name}
      sub={[d.cls(p), p.payerName].filter(Boolean).join(' · ')}
      onClose={onClose}
      actions={
        onOpenStatement && (
          <button type="button" onClick={onOpenStatement} className={GRAY}>
            <FileText className="h-4 w-4" aria-hidden="true" />
            {k('quick.openStatement')}
          </button>
        )
      }
    >
      <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{r ? k('quick.when', { what: h.what, day: d.day(r.on) }) : k('quick.received', { time: d.time(p), method })}</p>
      <HeroAmount text={d.money(r?.amount ?? p.amount)} />
      {h.why && r && <p className="m-0 mb-4 text-phone-footnote leading-4.5 text-text-secondary">{h.why}</p>}
      <QuickLookFacts
        facts={[
          {
            term: k('quick.receipt'),
            value: (
              <>
                {p.receiptNumber ? (
                  <button type="button" onClick={onOpenReceipt} className={cn('-my-1 inline-block rounded py-1 font-medium tabular-nums text-tint-ink hover:underline', focusRing)}>
                    {p.receiptNumber}
                  </button>
                ) : (
                  k('noReceipt')
                )}{' '}
                <Quiet>· {method}</Quiet>
              </>
            ),
          },
          ...(p.createdByName ? [{ term: k('quick.takenBy'), value: p.createdByName }] : []),
          ...(back ? [{ term: k('quick.moneyBack'), value: back }] : []),
        ]}
      />
      <WaitingRefund schoolId={schoolId} waiting={waiting} money={d.money} proposes={proposesRefund} />
    </QuickLookCard>
  )
}
