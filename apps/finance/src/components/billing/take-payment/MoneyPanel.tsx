/**
 * Money in, under the bills: the amount received (filled with what the ticked
 * bills owe until it is typed), a payment for the same family in the last ten
 * minutes, how it was paid by name (on PABSON schools also the wallets:
 * recorded only, with an optional transaction id), the reference a bank
 * transfer or cheque needs, the day it was received and a note. The receipt
 * and Take sit beside it (ReceiptSide). Cash over what is owed is change to
 * give back; other methods can't over-pay.
 */
import { useState, type ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { DateInput, Input, Textarea, cn } from '@edforge/ui'
import { OFFLINE_METHODS, isWalletMethod, manualMethodWord, type CalendarKind, type ManualMethod } from '../../../lib/finance'
import { methodName } from '../../../lib/finance-words'
import type { Allocation } from './pay-model'

export interface MoneyPanelProps {
  received: string
  onReceived: (v: string) => void
  presets: readonly { id: string; amount: number; studentId?: string }[]
  onPreset: (p: { id: string; amount: number; studentId?: string }) => void
  /** First name of a child, for a "{name} only" preset. */
  nameOf: (studentId: string) => string
  method: ManualMethod
  /** The methods offered: cash, bank transfer, cheque, and on PABSON schools the wallets. */
  methods?: readonly ManualMethod[]
  onMethod: (m: ManualMethod) => void
  reference: string
  onReference: (v: string) => void
  paidDate: string
  onPaidDate: (v: string) => void
  today: string
  calendar: CalendarKind
  calendarSystem: string
  notes: string
  onNotes: (v: string) => void
  allocation: Allocation
  amount: number
  money: (n: number) => string
  /** The school's currency; absent until the school has set one. */
  currency: string | undefined
  /** The ten-minute warning, drawn above "Paid by". */
  warning?: ReactNode
  /** A cheque is recorded as not cleared (finCheques). */
  chequeClears?: boolean
}

/** The counter's order: cash, then the QR and wallets the guardian holds up, then the bank. */
const ORDER: readonly ManualMethod[] = ['cash', 'fonepay', 'esewa', 'khalti', 'bank_transfer', 'connectips', 'cheque']

export function MoneyPanel(p: MoneyPanelProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.money.${key}`, o)
  const c = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.${key}`, o)
  const [noteOpen, setNoteOpen] = useState(!!p.notes)
  const a = p.allocation
  const offered = p.methods ?? OFFLINE_METHODS
  const methods = ORDER.filter((m) => offered.includes(m))
  const wallet = isWalletMethod(p.method)
  const hint = a.overpaid
    ? k('overpaid', { method: manualMethodWord(t, p.method), amount: p.money(a.toCollect) })
    : a.change > 0
      ? c('changeBack', { amount: p.money(a.change) })
      : a.leftAfter > 0 && p.amount > 0
        ? c('stays', { amount: p.money(a.leftAfter) })
        : a.toCollect > 0
          ? c('clearsAll')
          : k('nothing')

  return (
    <section aria-label={k('label')} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="take-payment-amount" className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{k('amount')}</label>
        <Input
          id="take-payment-amount"
          inputMode="decimal"
          onFocus={(e) => e.currentTarget.select()}
          value={p.received === '' && p.amount > 0 ? String(p.amount) : p.received}
          onChange={(e) => p.onReceived(e.target.value)}
          prefix={p.currency ? <span className="text-base font-medium text-[rgb(var(--text-secondary))]">{p.currency}</span> : undefined}
          aria-describedby="take-payment-amount-hint"
          className="min-h-13 text-phone-title3 font-semibold tabular-nums"
        />
        <p id="take-payment-amount-hint" role="status" className={cn('text-sm', a.overpaid ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
          {hint}
        </p>
        {p.presets.length > 1 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={k('presets')}>
            {p.presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => p.onPreset(preset)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-[rgb(var(--background-secondary))] px-3 text-xs text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]"
              >
                {preset.studentId ? k('preset.child', { name: p.nameOf(preset.studentId) }) : k(`preset.${preset.id}`)}
                <b className="tabular-nums text-[rgb(var(--text-primary))]">{p.money(preset.amount)}</b>
              </button>
            ))}
          </div>
        )}
        {p.warning}
      </div>

      <div className="flex flex-col gap-1.5">
        <span id="take-payment-method" className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{c('paidBy')}</span>
        <div role="radiogroup" aria-labelledby="take-payment-method" className="grid auto-cols-fr grid-flow-col gap-0.5 rounded-xl bg-[rgb(var(--background-secondary))] p-0.5">
          {methods.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={p.method === m}
              onClick={() => p.onMethod(m)}
              className={cn(
                'flex h-11 min-w-0 items-center justify-center truncate rounded-[10px] px-1 text-phone-footnote',
                p.method === m ? 'bg-[rgb(var(--background-primary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'text-[rgb(var(--text-secondary))]',
              )}
            >
              {methodName(m, t)}
            </button>
          ))}
        </div>
        {p.method !== 'cash' && (
          <label className="mt-2 flex flex-col gap-1 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
            {k(wallet ? 'walletReference' : p.method === 'cheque' ? 'chequeNumber' : 'bankReference')}
            <Input value={p.reference} maxLength={100} onChange={(e) => p.onReference(e.target.value)} className="font-mono" aria-describedby={wallet ? 'take-payment-wallet-hint' : undefined} />
            {wallet && <span id="take-payment-wallet-hint" className="text-xs font-normal">{k('walletHint')}</span>}
          </label>
        )}
        {p.method === 'cheque' && p.chequeClears && <p className="text-sm text-[rgb(var(--text-secondary))]">{c('chequePending')}</p>}
      </div>

      <DateInput label={k('receivedOn')} value={p.paidDate} onChange={p.onPaidDate} max={p.today} today={p.today} calendarSystem={p.calendarSystem} />

      {noteOpen ? (
        <label className="flex flex-col gap-1 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
          {k('note')}
          <Textarea value={p.notes} maxLength={500} rows={2} onChange={(e) => p.onNotes(e.target.value)} />
        </label>
      ) : (
        <button type="button" onClick={() => setNoteOpen(true)} className="w-fit text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
          {k('note')}
        </button>
      )}
    </section>
  )
}
