/**
 * Money in: the amount first (empty, focused), presets on the same row, how
 * it was paid (on PABSON schools also eSewa, Khalti, FonePay QR, ConnectIPS:
 * recorded only, with an optional transaction id), the reference a bank
 * transfer or cheque needs, the day it was
 * received, the split between children, the receipt it makes, and Record.
 * Cash over what is owed is change to give back; other methods can't over-pay.
 */
import { useId, useState } from 'react'
import { Banknote, Building2, Info, Landmark, QrCode, ReceiptText, Smartphone, Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { DateInput, Input, StickySaveBar, Textarea, cn } from '@edforge/ui'
import { OFFLINE_METHODS, dayLabel, isWalletMethod, manualMethodLabel, manualMethodWord, type CalendarKind, type ManualMethod } from '../../../lib/finance'
import { amountInWords } from '../../../utils/amount-in-words'
import type { Allocation, Child, ReceiptPlan } from './pay-model'

export interface MoneyPanelProps {
  received: string
  onReceived: (v: string) => void
  presets: readonly { id: string; amount: number; studentId?: string }[]
  onPreset: (p: { id: string; amount: number; studentId?: string }) => void
  ticked: number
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
  children: readonly Child[]
  plan: ReceiptPlan
  /** The payer's account says a payment came in today (S3-11): their name. */
  paidToday?: string
  blocked: string | null
  busy: boolean
  onRecord: () => void
  amount: number
  lang: 'en' | 'ne'
  money: (n: number) => string
  currency: string
}

// Shades of the one brand tint: the legend under the bar names each child.
const SPLIT = ['bg-[rgb(var(--tint))]', 'bg-[rgb(var(--tint)/0.65)]', 'bg-[rgb(var(--tint)/0.4)]', 'bg-[rgb(var(--text-tertiary))]', 'bg-[rgb(var(--tint)/0.2)]']
const METHOD_ICON: Record<ManualMethod, typeof Banknote> = {
  cash: Banknote,
  bank_transfer: Building2,
  cheque: Landmark,
  esewa: Wallet,
  khalti: Wallet,
  fonepay: QrCode,
  connectips: Smartphone,
}

export function MoneyPanel(p: MoneyPanelProps) {
  const { t } = useTranslation('payments')
  const blockedId = useId()
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.money.${key}`, o)
  const [noteOpen, setNoteOpen] = useState(!!p.notes)
  const a = p.allocation
  const nameOf = (id: string) => p.children.find((c) => c.studentId === id)?.name ?? ''
  const split = p.children.filter((c) => (a.byChild.get(c.studentId) ?? 0) > 0)
  const methodWord = manualMethodWord(t, p.method)
  const methods = p.methods ?? OFFLINE_METHODS
  const wallets = methods.filter(isWalletMethod)
  const wallet = isWalletMethod(p.method)
  const methodButton = (m: ManualMethod) => {
    const Icon = METHOD_ICON[m]
    return (
      <button
        key={m}
        type="button"
        role="radio"
        aria-checked={p.method === m}
        onClick={() => p.onMethod(m)}
        className={cn('flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-1 py-2 text-sm', p.method === m ? 'bg-[rgb(var(--background-primary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'text-[rgb(var(--text-secondary))]')}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
        {manualMethodLabel(t, m)}
      </button>
    )
  }

  const planText =
    p.plan.kind === 'none'
      ? k('plan.none')
      : p.plan.kind === 'own'
        ? p.children.length > 1
          ? k('plan.own', { name: nameOf(p.plan.studentId) })
          : k('plan.one')
        : p.plan.kind === 'one'
          ? p.plan.children > 1
            ? k('plan.family', { names: split.map((c) => c.name.split(' ')[0]).join(', '), count: p.plan.invoices })
            : k('plan.one')
          : k('plan.several', { count: p.plan.count })

  return (
    <section aria-label={k('label')} className="flex flex-col rounded-2xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] shadow-md">
      <header className="flex items-center justify-between rounded-t-2xl bg-[rgb(var(--background-secondary))] px-5 py-3 text-sm">
        <b className="text-[rgb(var(--text-primary))]">{k('title')}</b>
        <span className="text-[rgb(var(--text-secondary))]">{k('today', { date: dayLabel(p.today, p.calendar, p.lang) })}</span>
      </header>
      <div className="flex flex-col gap-4 px-5 py-4">
        {p.paidToday && (
          <p role="note" className="flex gap-2 rounded-xl bg-[rgb(var(--state-info-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-info-fg))]">
            <Info className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
            <span>
              <b className="block">{k('paidToday', { name: p.paidToday })}</b>
              {k('paidTodayBody')}
            </span>
          </p>
        )}
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between text-sm">
            <label htmlFor="take-payment-amount" className="font-semibold text-[rgb(var(--text-primary))]">{k('amount')}</label>
            <span className="text-[rgb(var(--text-secondary))]">{k('tickedOwe', { amount: p.money(a.toCollect) })}</span>
          </div>
          <Input
            id="take-payment-amount"
            autoFocus
            inputMode="decimal"
            onFocus={(e) => e.currentTarget.select()}
            value={p.received}
            onChange={(e) => p.onReceived(e.target.value)}
            placeholder={k('placeholder')}
            prefix={<span className="text-xs font-semibold">{p.currency}</span>}
            className="text-lg font-bold"
          />
          {p.presets.length > 0 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={k('presets')}>
              {p.presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => p.onPreset(preset)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--tint-soft)/0.4)] px-3 py-1 text-xs text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--tint))]"
                >
                  {preset.studentId ? k('preset.child', { name: nameOf(preset.studentId).split(' ')[0] }) : k(`preset.${preset.id}`)}
                  <b className="tabular-nums text-[rgb(var(--text-primary))]">{p.money(preset.amount)}</b>
                </button>
              ))}
            </div>
          )}
          <p role="status" className={cn('rounded-xl px-3 py-2 text-sm', a.overpaid ? 'bg-[rgb(var(--state-danger-bg)/0.2)] text-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--state-info-bg))] text-[rgb(var(--state-info-fg))]')}>
            {p.amount <= 0
              ? k('nothing')
              : a.overpaid
                ? k('overpaid', { method: methodWord, amount: p.money(a.toCollect) })
                : [a.partPaid > 0 ? k('clears', { cleared: a.cleared, total: p.ticked, part: a.partPaid }) : k('clearsOnly', { cleared: a.cleared, total: p.ticked }), a.leftAfter > 0 ? k('stillOwed', { amount: p.money(a.leftAfter) }) : '', a.change > 0 ? k('change', { amount: p.money(a.change) }) : ''].filter(Boolean).join(' ')}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{k('how')}</span>
          <div role="radiogroup" aria-label={k('how')} className="flex flex-col gap-1 rounded-xl bg-[rgb(var(--tint-soft)/0.45)] p-1">
            <div className="grid grid-cols-3 gap-1">{OFFLINE_METHODS.filter((m) => methods.includes(m)).map(methodButton)}</div>
            {wallets.length > 0 && (
              <div role="group" aria-label={k('wallets')} className="grid grid-cols-2 gap-1">
                {wallets.map(methodButton)}
              </div>
            )}
          </div>
          {p.method !== 'cash' && (
            <label className="flex flex-col gap-1 text-sm font-semibold text-[rgb(var(--text-primary))]">
              {k(wallet ? 'walletReference' : p.method === 'cheque' ? 'chequeNumber' : 'bankReference')}
              <Input value={p.reference} maxLength={100} onChange={(e) => p.onReference(e.target.value)} className="font-mono" aria-describedby={wallet ? 'take-payment-wallet-hint' : undefined} />
              {wallet && <span id="take-payment-wallet-hint" className="text-xs font-normal text-[rgb(var(--text-secondary))]">{k('walletHint')}</span>}
            </label>
          )}
        </div>

        <DateInput label={k('receivedOn')} value={p.paidDate} onChange={p.onPaidDate} max={p.today} today={p.today} calendarSystem={p.calendarSystem} />

        {split.length > 1 && (
          <div className="flex flex-col gap-2 text-sm">
            <span className="font-semibold text-[rgb(var(--text-primary))]">{k('split')}</span>
            <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={split.map((c) => `${c.name} ${p.money(a.byChild.get(c.studentId) ?? 0)}`).join(', ')}>
              {split.map((c, i) => (
                <i key={c.studentId} className={SPLIT[i % SPLIT.length]} style={{ flex: a.byChild.get(c.studentId) ?? 0 }} />
              ))}
            </div>
            <p className="flex flex-wrap gap-x-4 text-xs text-[rgb(var(--text-secondary))]">
              {split.map((c, i) => (
                <span key={c.studentId} className="inline-flex items-center gap-1.5">
                  <i aria-hidden="true" className={cn('h-2 w-2 rounded-sm', SPLIT[i % SPLIT.length])} />
                  {c.name.split(' ')[0]} {p.money(a.byChild.get(c.studentId) ?? 0)}
                </span>
              ))}
            </p>
          </div>
        )}

        <p className="flex items-center gap-3 rounded-xl bg-[rgb(var(--tint-soft)/0.45)] px-3 py-2.5 text-sm text-[rgb(var(--text-secondary))]">
          <ReceiptText className="h-4 w-4 flex-none text-[rgb(var(--tint-ink))]" aria-hidden="true" />
          {planText}
        </p>

        {noteOpen ? (
          <label className="flex flex-col gap-1 text-sm font-semibold text-[rgb(var(--text-primary))]">
            {k('note')}
            <Textarea value={p.notes} maxLength={500} rows={2} onChange={(e) => p.onNotes(e.target.value)} />
          </label>
        ) : (
          <button type="button" onClick={() => setNoteOpen(true)} className="w-fit text-sm font-semibold text-[rgb(var(--text-primary))] hover:underline">
            + {k('note')}
          </button>
        )}
      </div>
      {/* The record button stays in reach while the long panel scrolls (S13-17, W4-8). */}
      <StickySaveBar
        className="rounded-b-2xl px-5"
        summary={a.applied > 0 ? <span className="text-xs font-normal text-[rgb(var(--text-secondary))]">{amountInWords(a.applied, p.lang)}</span> : undefined}
        // Until it can be recorded, the button is muted, says what is missing, and is
        // described by that reason for assistive tech (as before S13-17; R9).
        primary={{
          label: p.blocked ?? k('record', { amount: p.money(a.applied), method: methodWord }),
          onPress: p.onRecord,
          busy: p.busy,
          disabled: p.busy,
          tone: p.blocked ? 'secondary' : 'primary',
          describedBy: p.blocked ? blockedId : undefined,
        }}
      />
      {p.blocked && <span id={blockedId} className="sr-only">{p.blocked}</span>}
    </section>
  )
}
