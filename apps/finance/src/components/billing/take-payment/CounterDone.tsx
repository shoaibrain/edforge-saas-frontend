/**
 * Taken: the money, who it came from and how, each receipt with its state (a
 * cheque waits to clear), Print and Share, what is left on the account, and
 * Next payment. A request that failed says what was not recorded.
 */
import { AlertTriangle, Check, Clock, Printer, Share2, Plus } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Button, GroupedList, ListRow } from '@edforge/ui'
import { paymentWord } from '../../../lib/finance-words'
import { FinanceWordMark } from '../../shared/FinanceWordMark'
import { recordedReduction } from './counter-discount'
import type { PayResult } from './useTakePayment'

export interface CounterDoneProps {
  result: PayResult
  from: string
  method: string
  student: { studentId?: string; name: string }
  left: number
  money: (n: number) => string
  onPrint: (paymentId: string, receiptNumber?: string) => void
  onShare: (paymentId: string, receiptNumber?: string) => void
  onNext: () => void
  onAccount: (studentId: string) => void
  /** Kept on this device, to send when back online (F-5b). */
  queued?: boolean
  /** The phone draws Next payment in its own bar. */
  next?: boolean
}

export function CounterDone({ result, from, method, student, left, money, onPrint, onShare, onNext, onAccount, queued = false, next = true }: CounterDoneProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.done.${key}`, o)
  const total = result.recorded.reduce((n, p) => n + p.amount, 0)
  const reduced = recordedReduction(result.recorded)
  const numbers = result.recorded.map((p) => p.receiptNumber).filter(Boolean).join(', ')
  const first = result.recorded[0]

  return (
    <section aria-live="polite" className="flex flex-col">
      {result.recorded.length > 0 && (
        <div className="flex flex-col items-center px-0 pb-2 pt-6 text-center">
          <span aria-hidden="true" className="mb-3.5 grid h-18 w-18 place-items-center rounded-full bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]">
            {queued ? <Clock className="h-10 w-10" strokeWidth={2} /> : <Check className="h-10 w-10" strokeWidth={2} />}
          </span>
          <p className={/* allow-arbitrary-spacing: the approved counter hero figure, 40 on 44 */ 'text-[40px] font-bold leading-[44px] tabular-nums text-[rgb(var(--text-primary))]'}>{money(total)}</p>
          <p className="mt-1.5 text-phone-subhead text-[rgb(var(--text-secondary))]">
            {queued ? k('queued') : numbers ? k('received', { name: from, method, number: numbers, count: result.recorded.length }) : k('receivedNoNumber', { name: from, method })}
          </p>
          {result.recorded.map((p) => {
            const word = paymentWord(p, t)
            return word ? <FinanceWordMark key={p.id} word={word} record className="mt-2" /> : null
          })}
          {reduced > 0 && <p className="mt-1.5 text-sm text-[rgb(var(--text-secondary))]">{t('takePayment.paid.discounted', { amount: money(reduced) })}</p>}
        </div>
      )}
      {result.failed && (
        <p role="alert" className="mt-3 flex gap-2 rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
          {result.recorded.length > 0 ? t('takePayment.paid.partly', { count: result.failed.left, message: result.failed.message }) : result.failed.message}
        </p>
      )}
      {first && (
        <div className="mt-2 flex justify-center gap-2">
          <Button variant="secondary" onClick={() => onPrint(first.id, first.receiptNumber ?? undefined)}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            {k('print')}
          </Button>
          <Button variant="secondary" onClick={() => onShare(first.id, first.receiptNumber ?? undefined)}>
            <Share2 className="h-4 w-4" aria-hidden="true" />
            {k('share')}
          </Button>
        </div>
      )}
      {result.recorded.length > 1 && (
        <GroupedList className="mt-4" aria-label={k('receipts')}>
          {result.recorded.map((p) => (
            <ListRow key={p.id} title={<Link to="/payments/$paymentId/receipt" params={{ paymentId: p.id }} search={{ recorded: true } as never} className="font-mono font-semibold">{p.receiptNumber ?? p.id}</Link>} value={<span className="tabular-nums">{money(p.amount)}</span>} />
          ))}
        </GroupedList>
      )}
      {student.studentId && (
        <GroupedList className="mt-6" aria-label={k('account', { name: student.name })}>
          <ListRow title={k('account', { name: student.name })} subtitle={left > 0 ? k('stillOwes', { amount: money(left) }) : k('nothingLeft')} onPress={() => onAccount(student.studentId!)} />
        </GroupedList>
      )}
      {next && (
        <div className="mt-5 flex justify-center">
          <Button size="lg" onClick={onNext}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {k('next')}
          </Button>
        </div>
      )}
    </section>
  )
}
