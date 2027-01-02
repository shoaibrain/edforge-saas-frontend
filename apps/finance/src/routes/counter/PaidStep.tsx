/** Taken: what came in, what changed, the receipt to print or send, and the next payment. */
import { useEffect, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, ChevronRight, Plus, Printer, Share } from 'lucide-react'
import { useIsPhone } from '@edforge/ui'
import { useDownloadReceiptPdf } from '@edforge/finance-services'
import { useShareReceipt } from '../../lib/share-receipt'
import { CounterReceipt } from './CounterReceipt'
import { DrawerCash } from './Take'
import type { Counter } from './useCounter'
import { useCounterWords } from './words'

export function PaidStep({ c, schoolId, commits }: { c: Counter; schoolId: string; commits: boolean }) {
  const { k, money, method, day } = useCounterWords()
  const phone = useIsPhone()
  const taken = c.taken ?? []
  const settled = c.settled!
  const name = c.student?.fullName ?? settled.lines[0]?.studentName ?? ''
  const contact = c.family?.primaryContact.name
  const first = name.split(' ')[0] ?? name
  const pdf = useDownloadReceiptPdf()
  const share = useShareReceipt()
  const receipt = taken[0]
  // The button that took the money is gone: without this the keyboard and a screen reader start again at the top.
  const amount = useRef<HTMLParagraphElement>(null)
  useEffect(() => amount.current?.focus({ preventScroll: true }), [])

  const actions = receipt && (
    <div className="ct-actions">
      <button type="button" onClick={() => pdf.mutate({ schoolId, paymentId: receipt.id, receiptNumber: receipt.receiptNumber ?? undefined })} className="ef-press ct-btn ct-btn-gray">
        <Printer aria-hidden="true" />
        {k('print')}
      </button>
      <button type="button" onClick={() => share.mutate({ schoolId, paymentId: receipt.id, receiptNumber: receipt.receiptNumber, title: k('shareTitle', { name, number: receipt.receiptNumber ?? '' }) })} className="ef-press ct-btn ct-btn-gray">
        <Share aria-hidden="true" />
        {k('share')}
      </button>
    </div>
  )

  const done = (
    <div className="ct-done">
      <span aria-hidden="true" className="ct-ok">
        <Check />
      </span>
      {/* A figure, as drawn: it takes focus so a screen reader reads it first. */}
      <p ref={amount} tabIndex={-1} className="ct-hero">
        {money(settled.sums.taken)}
      </p>
      <p>
        {settled.date < c.today
          ? contact
            ? k('receivedFromOn', { name: contact, method: method(settled.method), date: day(settled.date) })
            : k('receivedOn', { method: method(settled.method), date: day(settled.date) })
          : contact
            ? k('receivedFrom_', { name: contact, method: method(settled.method) })
            : k('received', { method: method(settled.method) })}{' '}
        {k('receiptNumber', { number: taken.map((p) => p.receiptNumber).filter(Boolean).join(', ') })}
      </p>
      {settled.notRecorded > 0 && (
        <p role="alert" className="mt-4 rounded-[var(--radius-md)] bg-[rgb(var(--state-danger-bg))] px-3.5 py-3 text-left text-sm text-[rgb(var(--state-danger-fg))]">
          {k('notAllRecorded', { amount: money(settled.notRecorded) })} {c.refusal}
        </p>
      )}
    </div>
  )

  const changed = (
    <section className="ct-card ct-after ct-changed" aria-labelledby="counter-changed">
      <h3 id="counter-changed">{k('whatChanged')}</h3>
      <div>
        <span>{k('account', { name: first })}</span>
        <b>{settled.sums.left > 0 ? k('owedAfter', { amount: money(settled.sums.left) }) : k('paidUp')}</b>
      </div>
      <div>
        <span>{k('drawerCash')}</span>
        <b>
          <DrawerCash adds={settled.sums.drawerCash} before={settled.cashBefore} />
        </b>
      </div>
    </section>
  )

  const account = (
    <div className="ef-group ct-group ct-account">
      <Link to="/accounts/$studentId" params={{ studentId: c.studentId! }} search={{}} className="ef-press ct-row">
        <span className="ct-main" data-clarity-mask="true">
          <span className="ct-title">{k('accountLink', { name })}</span>
          <span className="ct-sub">{settled.sums.left > 0 ? k('stillOwed', { amount: money(settled.sums.left) }) : k('nothingLeft')}</span>
        </span>
        <ChevronRight aria-hidden="true" />
      </Link>
    </div>
  )

  if (phone) {
    return (
      <div className="ct">
        {done}
        <div className="my-4.5">
          <CounterReceipt c={c} studentName={name} />
        </div>
        {actions}
        {account}
      </div>
    )
  }

  return (
    <div className="ct ct-wide">
      <div>
        {done}
        {actions}
        {changed}
        {/* A tablet in the hand has it in the foot. */}
        {commits ? (
          <div className="ct-next">
            <button type="button" data-task-commit="" onClick={c.next} className="ef-press ct-btn ct-btn-filled">
              <Plus aria-hidden="true" />
              {k('nextPayment')}
            </button>
          </div>
        ) : null}
        {account}
      </div>
      <div className="ct-side">
        <p className="ct-label mb-2">{k('theReceipt')}</p>
        <CounterReceipt c={c} studentName={name} />
      </div>
    </div>
  )
}
