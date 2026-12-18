/**
 * Taken, on a computer or iPad: the money and who it came from, Print and
 * Share, "What changed" (the account, the drawer, the receipt), Next payment
 * and the student's account. Taken offline (F-5b) it says the payment is
 * queued: the slip prints now with no number, and each waiting payment says
 * when it was sent. A request that failed says what was not recorded.
 */
import { AlertTriangle, Check, Clock, Plus, Printer, Share2 } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Button, GroupedList, ListRow } from '@edforge/ui'
import { paymentWord } from '../../../lib/finance-words'
import { FinanceWordMark } from '../../shared/FinanceWordMark'
import { QueuedNote } from './CounterDone'
import { recordedReduction } from './counter-discount'
import { WhatChanged, type DeskEffect } from './DeskSide'
import type { PayResult } from './useTakePayment'

export interface DeskDoneProps {
  result: PayResult
  from: string
  method: string
  student: { studentId?: string; name: string }
  effect: DeskEffect
  money: (n: number) => string
  onPrint: (paymentId: string, receiptNumber?: string) => void
  onShare: (paymentId: string, receiptNumber?: string) => void
  onPrintSlip: () => void
  onNext: () => void
  onAccount: (studentId: string) => void
  timeZone?: string
}

export function DeskDone({ result, from, method, student, effect, money, onPrint, onShare, onPrintSlip, onNext, onAccount, timeZone }: DeskDoneProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.done.${key}`, o)
  const d = (key: string, o?: Record<string, unknown>) => t(`takePayment.desk.${key}`, o)
  const queued = !!result.queued && result.queued.ids.length > 0
  const total = result.recorded.reduce((n, p) => n + p.amount, 0) + (result.queued?.amount ?? 0)
  const reduced = recordedReduction(result.recorded)
  const numbers = result.recorded.map((p) => p.receiptNumber).filter(Boolean).join(', ')
  const first = result.recorded[0]
  const taken = result.recorded.length > 0 || queued

  return (
    <section aria-live="polite" className="flex flex-col">
      {taken && (
        <div className="flex flex-col items-center pb-2 pt-6 text-center">
          <span aria-hidden="true" className="mb-3.5 grid h-18 w-18 place-items-center rounded-full bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]">
            {queued ? <Clock className="h-10 w-10" strokeWidth={2} /> : <Check className="h-10 w-10" strokeWidth={2} />}
          </span>
          <p className={/* allow-arbitrary-spacing: the approved counter hero figure, 40 on 44 */ 'text-[40px] font-bold leading-[44px] tabular-nums text-[rgb(var(--text-primary))]'}>{money(total)}</p>
          <p className="mt-1.5 text-phone-subhead text-[rgb(var(--text-secondary))]">
            {queued ? d('queuedHero') : numbers ? d('received', { name: from, method, number: numbers, count: result.recorded.length }) : k('receivedNoNumber', { name: from, method })}
          </p>
          {result.recorded.map((p) => {
            const word = paymentWord(p, t)
            return word ? <FinanceWordMark key={p.id} word={word} record className="mt-2" /> : null
          })}
          {queued && result.queued!.ids.map((id) => <QueuedNote key={id} id={id} timeZone={timeZone} />)}
          {reduced > 0 && <p className="mt-1.5 text-sm text-[rgb(var(--text-secondary))]">{t('takePayment.paid.discounted', { amount: money(reduced) })}</p>}
        </div>
      )}
      {result.failed && (
        <p role="alert" className="mt-3 flex gap-2 rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
          {result.recorded.length > 0 ? t('takePayment.paid.partly', { count: result.failed.left, message: result.failed.message }) : result.failed.message}
        </p>
      )}
      {(first || queued) && (
        <div className="mt-2 flex justify-center gap-2">
          <Button variant="secondary" onClick={() => (first ? onPrint(first.id, first.receiptNumber ?? undefined) : onPrintSlip())}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            {k('print')}
          </Button>
          {first && (
            <Button variant="secondary" onClick={() => onShare(first.id, first.receiptNumber ?? undefined)}>
              <Share2 className="h-4 w-4" aria-hidden="true" />
              {k('share')}
            </Button>
          )}
        </div>
      )}
      {result.recorded.length > 1 && (
        <GroupedList className="mt-4" aria-label={k('receipts')}>
          {result.recorded.map((p) => (
            <ListRow key={p.id} title={<Link to="/payments/$paymentId/receipt" params={{ paymentId: p.id }} search={{ recorded: true } as never} className="font-mono font-semibold">{p.receiptNumber ?? p.id}</Link>} value={<span className="tabular-nums">{money(p.amount)}</span>} />
          ))}
        </GroupedList>
      )}
      {taken && <WhatChanged effect={effect} money={money} receipt={result.recorded.length === 1 ? (first?.receiptNumber ?? null) : null} queued={queued} />}
      <div className="mt-5 flex justify-center">
        <Button onClick={onNext}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {k('next')}
        </Button>
      </div>
      {student.studentId && (
        <GroupedList className="mt-6" aria-label={k('account', { name: student.name })}>
          <ListRow
            title={k('account', { name: student.name })}
            subtitle={effect.owedAfter === undefined ? undefined : effect.owedAfter > 0 ? k('stillOwes', { amount: money(effect.owedAfter) }) : k('nothingLeft')}
            onPress={() => onAccount(student.studentId!)}
          />
        </GroupedList>
      )}
    </section>
  )
}
