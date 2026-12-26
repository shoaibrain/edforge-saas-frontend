/**
 * The receipt's history, for the office only: recorded, then each refund, a
 * declined or waiting request, or the void, with who and why. What happened to
 * the money comes from the payment itself; who did it comes from the audit
 * trail and the refund requests, and a name we do not hold is left out.
 */
import { formatSchoolTime, schoolDayOf } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useLedgerAudit, useRefundRequests, useUserDisplayNames, type LedgerAuditEntry, type RefundRecord } from '@edforge/finance-services'
import type { Payment } from '@edforge/types'
import { refundReason } from '../../../lib/finance'
import { refundWord } from '../../../lib/finance-words'
import { formatPaymentGateway } from '../invoice-detail/gateway-label'
import { Timeline } from './sections'

const REQUEST_ID = /^Refund request ([0-9a-f]{8}-[0-9a-f-]{27}):/i

interface Props {
  schoolId: string
  payment: Payment
  method: string
  voidReason?: string
  /** The school day the money was paid. */
  paidOn: string
  waiting?: RefundRecord
  approver: string
  /** Set while the server holds refund requests. */
  asks: boolean
  money: (amount: number) => string
  day: (iso: string) => string
  timeZone: string
}

export function WhatHappened({ schoolId, payment, method, voidReason, paidOn, waiting, approver, asks, money, day, timeZone }: Props) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`receiptPage.history.${key}`, o)
  const language = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const trail = useLedgerAudit(schoolId, 'PAYMENT', payment.id).items
  const done = useRefundRequests(asks ? schoolId : undefined, { status: 'completed' }).rows.filter((r) => r.paymentId === payment.id)
  const declined = useRefundRequests(asks ? schoolId : undefined, { status: 'rejected' }).rows.filter((r) => r.paymentId === payment.id)

  const refunds = [...(payment.refunds ?? [])].filter((r) => r.status !== 'failed').sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const unused = trail.filter((e) => e.action === 'payment.refunded')
  const withEntry = refunds.map((refund) => {
    const at = unused.findIndex((e) => e.amount === refund.amount && refundReason(e.reason) === refundReason(refund.reason))
    const entry: LedgerAuditEntry | undefined = at < 0 ? undefined : unused.splice(at, 1)[0]
    const asked = done.find((r) => r.id === REQUEST_ID.exec(entry?.reason ?? '')?.[1])
    return { refund, entry, asked }
  })
  const voided = payment.status === 'cancelled' ? trail.find((e) => e.action === 'payment.voided') : undefined

  const names = useUserDisplayNames([
    ...trail.map((e) => e.actorId),
    ...[...done, ...declined, ...(waiting ? [waiting] : [])].flatMap((r) => [r.requestedBy, r.approvedBy ?? '']),
  ])
  const name = (id?: string | null) => (id ? names[id] : undefined)
  const clock = (iso: string) => formatSchoolTime(new Date(iso), { timeZone, language })
  const stamp = (iso: string) => `${day(iso)} · ${clock(iso)}`
  const quoted = (why?: string) => (why ? `“${why}”` : undefined)
  const join = (...parts: Array<string | undefined | false>) => parts.filter(Boolean).join(' · ')
  const by = (id?: string | null) => (name(id) ? k('by', { name: name(id) }) : undefined)

  const events = [
    { key: 'recorded', at: payment.createdAt, title: k('recorded'), line: join(stamp(payment.createdAt), payment.createdByName && k('by', { name: payment.createdByName })) },
    ...withEntry.map(({ refund, entry, asked }) => {
      const at = refund.refundedAt ?? entry?.occurredAt ?? refund.createdAt
      const asker = name(asked?.requestedBy)
      const decider = name(asked?.approvedBy ?? entry?.actorId)
      const how = asked?.returnMethod ? formatPaymentGateway(asked.returnMethod, t).toLocaleLowerCase(language) : method
      return {
        key: refund.id,
        at,
        title: refund.status === 'completed' ? k('refunded', { amount: money(refund.amount), method: how }) : `${refundWord(refund.status, t).label} · ${money(refund.amount)}`,
        line: join(stamp(at), asker && decider && asked?.requestedBy !== asked?.approvedBy ? k('askedApproved', { asker, approver: decider }) : by(entry?.actorId), quoted(refundReason(refund.reason))),
      }
    }),
    ...declined.map((r) => ({
      key: r.id,
      at: r.updatedAt,
      title: k('declined'),
      line: join(stamp(r.updatedAt), name(r.requestedBy) && k('askedBy', { name: name(r.requestedBy) }), quoted(r.rejectedReason ?? undefined)),
    })),
    ...(waiting
      ? [{ key: waiting.id, at: waiting.createdAt, title: k('askedFor'), line: join(day(waiting.createdAt), by(waiting.requestedBy), k('waits', { name: approver })) }]
      : []),
    ...(payment.status === 'cancelled'
      ? [{
          key: 'voided',
          at: voided?.occurredAt ?? '9999',
          title: k('voided'),
          line: join(
            voided && stamp(voided.occurredAt),
            voided && name(voided.actorId) && k(schoolDayOf(voided.occurredAt, timeZone) === paidOn ? 'byBeforeClose' : 'by', { name: name(voided.actorId) }),
            quoted(voidReason ?? voided?.reason),
          ),
        }]
      : []),
  ].sort((a, b) => a.at.localeCompare(b.at))

  return <Timeline heading={k('title')} events={events.map((e) => ({ ...e, strong: true }))} />
}
