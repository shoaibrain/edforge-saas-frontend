/** Taken: what came in, what changed, the receipt to print or send, and the next payment. */
import { useEffect, useRef } from 'react'
import { CircleCheck, ChevronRight, Plus, Printer, Share } from 'lucide-react'
import { TaskLayout, TaskLine, useIsPhone } from '@edforge/ui'
import { useDownloadReceiptPdf } from '@edforge/finance-services'
import { useShareReceipt } from '../../lib/share-receipt'
import { Card, Row } from './parts'
import { CounterReceipt } from './CounterReceipt'
import type { Counter } from './useCounter'
import { useCounterWords } from './words'

export function PaidStep({ c, schoolId, onOpenAccount }: { c: Counter; schoolId: string; onOpenAccount: () => void }) {
  const { k, money, method } = useCounterWords()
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
  const amount = useRef<HTMLHeadingElement>(null)
  useEffect(() => amount.current?.focus({ preventScroll: true }), [])

  const actions = receipt && (
    <div className="mt-2 flex justify-center gap-2">
      <button type="button" onClick={() => pdf.mutate({ schoolId, paymentId: receipt.id, receiptNumber: receipt.receiptNumber ?? undefined })} className="ef-press inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-4 text-sm font-semibold">
        <Printer aria-hidden="true" className="h-4 w-4" />
        {k('print')}
      </button>
      <button type="button" onClick={() => share.mutate({ schoolId, paymentId: receipt.id, receiptNumber: receipt.receiptNumber, title: k('shareTitle', { name, number: receipt.receiptNumber ?? '' }) })} className="ef-press inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-4 text-sm font-semibold">
        <Share aria-hidden="true" className="h-4 w-4" />
        {k('share')}
      </button>
    </div>
  )

  const done = (
    <div className="flex flex-col items-center pt-6 pb-2 text-center">
      <CircleCheck aria-hidden="true" className="mb-3.5 h-18 w-18 text-[rgb(var(--state-success-fg))]" strokeWidth={1.5} />
      <h2 ref={amount} tabIndex={-1} className="m-0 outline-none font-display text-3xl font-[650] tabular-nums [font-variation-settings:'wdth'_88]">{money(settled.sums.taken)}</h2>
      <p className="mt-1.5 mb-0 text-phone-subhead text-[rgb(var(--text-secondary))]">
        {contact ? k('receivedFrom_', { name: contact, method: method(settled.method) }) : k('received', { method: method(settled.method) })}
        {' '}
        {k('receiptNumber', { number: taken.map((p) => p.receiptNumber).filter(Boolean).join(', ') })}
      </p>
      {settled.notRecorded > 0 && (
        <p role="alert" className="mt-4 mb-0 rounded-[var(--radius-md)] bg-[rgb(var(--state-danger-bg))] px-3.5 py-3 text-left text-sm text-[rgb(var(--state-danger-fg))]">
          {k('notAllRecorded', { amount: money(settled.notRecorded) })} {c.refusal}
        </p>
      )}
    </div>
  )

  const changed = (
    <Card className="mt-7 px-4 pt-3.5 pb-1.5">
      <h3 className="m-0 mb-1 text-lg font-semibold">{k('whatChanged')}</h3>
      <TaskLine flush title={k('account', { name: first })} trailing={settled.sums.left > 0 ? k('owedAfter', { amount: money(settled.sums.left) }) : k('paidUp')} />
      <TaskLine title={k('drawerCash')} trailing={settled.sums.drawerCash > 0 ? `+ ${money(settled.sums.drawerCash)}` : k('noChange')} />
    </Card>
  )

  const account = (
    <Card className="mt-6">
      <Row title={k('accountLink', { name })} onPress={onOpenAccount} trailing={<ChevronRight aria-hidden="true" className="h-4 w-4" />} />
    </Card>
  )

  if (phone) {
    return (
      <div>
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
    <TaskLayout
      side={
        <div>
          <p className="m-0 mb-2 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{k('theReceipt')}</p>
          <CounterReceipt c={c} studentName={name} />
        </div>
      }
    >
      {done}
      {actions}
      {changed}
      <div className="mt-5 flex justify-center">
        <button type="button" data-task-commit="" onClick={c.next} className="ef-press inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--tint))] px-4.5 text-phone-subhead font-semibold text-[rgb(var(--on-tint))]">
          <Plus aria-hidden="true" className="h-4 w-4" />
          {k('nextPayment')}
        </button>
      </div>
      {account}
    </TaskLayout>
  )
}
