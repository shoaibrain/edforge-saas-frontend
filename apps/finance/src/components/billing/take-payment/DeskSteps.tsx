/**
 * Taking a payment on a computer or iPad: three step cards like Bill students.
 * Who (the student and their guardian), Bills (oldest first and ticked, the
 * brothers' and sisters' bills offered unticked) and Payment (Paid by first,
 * the amount received, then for cash what was handed over and what to give
 * back, for any other way the reference printed on the receipt).
 */
import type { ReactNode } from 'react'
import { AlertTriangle, Banknote, Check, RefreshCw } from 'lucide-react'
import { personPicture } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, Checkbox, Input, cn } from '@edforge/ui'
import type { FamilyOpenInvoicesResponse } from '@edforge/types'
import { dayLabel, isWalletMethod, type CalendarKind, type ManualMethod } from '../../../lib/finance'
import { lateWord, methodName } from '../../../lib/finance-words'
import type { CashGiven } from './desk-model'
import type { Allocation, OwedLine } from './pay-model'

const STEP = 'mb-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-4.5'
const ROW = 'flex min-h-13 cursor-pointer items-center gap-3 border-t border-[rgb(var(--separator))] py-2'
const TONE = { warning: 'text-[rgb(var(--state-warning-fg))]', danger: 'text-[rgb(var(--state-danger-fg))]' } as const
const FIELD_LABEL = 'text-phone-footnote font-medium text-[rgb(var(--text-secondary))]'
// The approved field is filled, not outlined (the kit's `f-inp`).
const FILLED = 'border-0 bg-[rgb(var(--background-tertiary))] shadow-none'
const BIG_FIELD = cn(FILLED, 'min-h-13 [&_input]:text-phone-title3 [&_input]:font-semibold [&_input]:tabular-nums')

function StepMark({ done, n }: { done: boolean; n: number }) {
  return done ? (
    <span aria-hidden="true" className="grid h-6.5 w-6.5 flex-none place-items-center rounded-full bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]">
      <Check className="h-3.75 w-3.75" strokeWidth={2.6} />
    </span>
  ) : (
    <span aria-hidden="true" className="grid h-6.5 w-6.5 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-phone-footnote font-bold text-[rgb(var(--text-secondary))]">
      {n}
    </span>
  )
}

function StepHead({ id, done, n, title, value }: { id: string; done: boolean; n: number; title: string; value?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <StepMark done={done} n={n} />
      <h3 id={id} className="m-0 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">{title}</h3>
      {value != null && <span className="ml-auto text-right text-sm tabular-nums text-[rgb(var(--text-secondary))]">{value}</span>}
    </div>
  )
}

export function WhoStep({ studentId, name, line, onChange }: { studentId?: string; name: string; line: string; onChange: () => void }) {
  const { t } = useTranslation('payments')
  return (
    <section aria-label={t('takePayment.desk.who')} className={cn(STEP, 'py-3')}>
      <div className="flex items-center gap-3.5">
        <StepMark done n={1} />
        <Avatar decorative name={name || '?'} src={studentId ? personPicture('student', studentId) : undefined} className="h-11 w-11 text-phone-subhead" />
        <div className="min-w-0">
          <b className="block text-phone-body font-semibold leading-6 text-[rgb(var(--text-primary))]">{name}</b>
          {line && <small className="block text-sm text-[rgb(var(--text-secondary))]">{line}</small>}
        </div>
        <button type="button" onClick={onChange} className="ml-auto text-phone-subhead font-semibold text-[rgb(var(--tint-ink))] hover:underline">
          {t('takePayment.counter.change')}
        </button>
      </div>
    </section>
  )
}

export interface BillsStepProps {
  lines: readonly OwedLine[]
  included: ReadonlySet<string>
  onIncluded: (next: Set<string>) => void
  allocation: Allocation
  siblings: FamilyOpenInvoicesResponse['openInvoices']
  picked: ReadonlySet<string>
  onSibling: (invoiceId: string) => void
  guardian?: string
  firstName: (studentId: string) => string
  gradeLabel: (g: string) => string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  /** An amount with no currency, as the bill rows show it. */
  num: (n: number) => string
  money: (n: number) => string
  loading: boolean
  failed: boolean
}

export function BillsStep(p: BillsStepProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.${key}`, o)
  const sibling = new Set(p.siblings.map((s) => s.studentId))
  const own = p.lines.filter((l) => !sibling.has(l.studentId))
  const many = new Set(own.map((l) => l.studentId)).size > 1
  const on = own.filter((l) => p.included.has(l.key)).length
  const toggle = (key: string) => p.onIncluded(new Set(p.included.has(key) ? [...p.included].filter((x) => x !== key) : [...p.included, key]))
  const due = (d: string) => dayLabel(d, p.calendar, p.lang).replace(/,? [0-9०-९]{4}$/, '')

  const row = (l: OwedLine) => {
    const ticked = p.included.has(l.key)
    const title = l.kind === 'opening' ? k('previousDues') : l.fee
    const paying = p.allocation.paying.get(l.key) ?? 0
    const late = lateWord(l.daysLate, t)
    const meta =
      l.duplicate && !ticked
        ? [k('billedTwice')]
        : [
            l.invoiceNumber,
            l.daysLate > 0 ? <span key="late" className={TONE[late.tone as keyof typeof TONE]}>{late.label}</span> : l.dueDate ? k('due', { date: due(l.dueDate) }) : null,
            ticked && paying > 0 && paying < l.owed ? k('paysPart', { amount: p.money(paying) }) : null,
          ].filter(Boolean)
    return (
      <label key={l.key} className={ROW}>
        <Checkbox size="lg" checked={ticked} onChange={() => toggle(l.key)} aria-label={title} />
        <span className="min-w-0 flex-1">
          <span className="block text-phone-subhead text-[rgb(var(--text-primary))]">{many ? `${p.firstName(l.studentId)} · ${title}` : title}</span>
          <span className="block text-sm text-[rgb(var(--text-secondary))]">
            {meta.map((m, i) => (
              <span key={i}>
                {i > 0 && ' · '}
                {m}
              </span>
            ))}
          </span>
        </span>
        <span className="tabular-nums text-[rgb(var(--text-primary))]">{p.num(l.owed)}</span>
      </label>
    )
  }

  return (
    <section aria-labelledby="desk-bills" className={STEP} aria-busy={p.loading || undefined}>
      <StepHead id="desk-bills" done={on > 0} n={2} title={t('takePayment.desk.bills')} value={own.length > 0 ? t('takePayment.desk.ticked', { on, count: own.length }) : undefined} />
      {p.failed ? (
        <p role="alert" className="border-t border-[rgb(var(--separator))] pt-3 text-sm text-[rgb(var(--state-danger-fg))]">{t('takePayment.loadFailed')}</p>
      ) : p.loading ? (
        <p role="status" className="border-t border-[rgb(var(--separator))] pt-3 text-sm text-[rgb(var(--text-secondary))]">{t('takePayment.loading')}</p>
      ) : own.length === 0 ? (
        <p className="border-t border-[rgb(var(--separator))] pt-3 text-sm text-[rgb(var(--text-secondary))]">{k('nothingOwed')}</p>
      ) : (
        own.map(row)
      )}
      {p.siblings.length > 0 && (
        <>
          <div className="mt-1.5 flex justify-between gap-3 border-t border-[rgb(var(--separator))] pt-3 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
            <span>{k('also')}</span>
            {p.guardian && <span>{t('takePayment.desk.paysForBoth', { name: p.guardian })}</span>}
          </div>
          {p.siblings.map((b, i) => (
            <label key={b.invoiceId} className={cn(ROW, i === 0 && 'border-t-0')}>
              <Checkbox size="lg" checked={p.picked.has(b.invoiceId)} onChange={() => p.onSibling(b.invoiceId)} aria-label={k('addSibling', { name: b.studentName.split(' ')[0], bill: b.invoiceNumber })} />
              <Avatar decorative name={b.studentName} src={personPicture('student', b.studentId)} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block text-phone-subhead text-[rgb(var(--text-primary))]">{[b.studentName, b.gradeLevel ? p.gradeLabel(b.gradeLevel) : ''].filter(Boolean).join(' · ')}</span>
                <span className="block text-sm text-[rgb(var(--text-secondary))]">{[b.invoiceNumber, k('due', { date: due(b.dueDate.slice(0, 10)) })].join(' · ')}</span>
              </span>
              <span className="tabular-nums text-[rgb(var(--text-primary))]">{p.num(b.amountDue)}</span>
            </label>
          ))}
        </>
      )}
    </section>
  )
}

/**
 * The approved order: cash, then the QR and wallets the guardian holds up, then the bank; a cheque
 * last, because the offline counter queues it with cash. connectIPS is not on the approved control
 * (the phone counter still offers it).
 */
const ORDER: readonly ManualMethod[] = ['cash', 'fonepay', 'esewa', 'khalti', 'bank_transfer', 'cheque']

export interface PaymentStepProps {
  applied: number
  method: ManualMethod
  methods: readonly ManualMethod[]
  onMethod: (m: ManualMethod) => void
  /** The amount field's text: what is typed, else the amount filled in. */
  amountText: string
  onAmount: (v: string) => void
  amountHint: string
  overpaid: boolean
  givenText: string
  onGiven: (v: string) => void
  cash: CashGiven
  reference: string
  onReference: (v: string) => void
  chequeClears: boolean
  /** The school's currency code, when the school has set one. */
  currency: string | undefined
  money: (n: number) => string
  /** The ten-minute warning and an "already paid today" note. */
  warning?: ReactNode
  /** Nothing was recorded: why, by the refusal's code. */
  error: string | null
  onRetry: () => void
}

export function PaymentStep(p: PaymentStepProps) {
  const { t } = useTranslation('payments')
  const d = (key: string, o?: Record<string, unknown>) => t(`takePayment.desk.${key}`, o)
  const methods = ORDER.filter((m) => p.methods.includes(m))
  const label = (m: ManualMethod) => (m === 'fonepay' || m === 'bank_transfer' ? d(`method.${m}`) : methodName(m, t))
  const cash = p.method === 'cash'
  const prefix = p.currency ? <span className="text-base font-medium text-[rgb(var(--text-secondary))]">{p.currency}</span> : null
  return (
    <section aria-labelledby="desk-payment" className={STEP}>
      <StepHead id="desk-payment" done={false} n={3} title={d('payment')} value={p.money(p.applied)} />
      <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
        <div className="col-span-2 flex flex-col gap-1.5">
          <span id="desk-method" className={FIELD_LABEL}>{t('takePayment.counter.paidBy')}</span>
          <div role="radiogroup" aria-labelledby="desk-method" className="flex w-full gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-0.5">
            {methods.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={p.method === m}
                onClick={() => p.onMethod(m)}
                className={cn(
                  'flex h-11 min-w-0 flex-1 items-center justify-center truncate rounded-[10px] px-1 text-phone-footnote',
                  p.method === m ? 'bg-[rgb(var(--background-primary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'text-[rgb(var(--text-secondary))]',
                )}
              >
                {label(m)}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="desk-amount" className={FIELD_LABEL}>{t('takePayment.money.amount')}</label>
          <Input
            id="desk-amount"
            inputMode="decimal"
            value={p.amountText}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => p.onAmount(e.target.value)}
            prefix={prefix ?? undefined}
            aria-describedby="desk-amount-hint"
            size="lg"
            className={BIG_FIELD}
          />
          <p id="desk-amount-hint" role="status" className={cn('text-phone-footnote', p.overpaid ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
            {p.amountHint}
          </p>
        </div>
        {cash ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="desk-given" className={FIELD_LABEL}>{d('cashGiven')}</label>
            <Input
              id="desk-given"
              inputMode="decimal"
              value={p.givenText === '' ? (p.cash.given > 0 ? String(p.cash.given) : '') : p.givenText}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => p.onGiven(e.target.value)}
              prefix={prefix ?? undefined}
              aria-describedby="desk-given-hint"
              size="lg"
              className={BIG_FIELD}
            />
            {p.cash.back > 0 ? (
              <p id="desk-given-hint" role="status" className="mt-0.5 flex items-center gap-2 rounded-xl bg-[rgb(var(--state-success-bg))] px-3 py-2 text-sm font-semibold text-[rgb(var(--state-success-fg))]">
                <Banknote className="h-4 w-4 flex-none" aria-hidden="true" />
                <span>
                  {d('giveBack')} <b className="tabular-nums">{p.money(p.cash.back)}</b>
                </span>
              </p>
            ) : (
              <p id="desk-given-hint" role="status" className={cn('text-phone-footnote', p.cash.short > 0 ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
                {p.cash.short > 0 ? d('short', { amount: p.money(p.cash.short) }) : d('exact')}
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="desk-reference" className={FIELD_LABEL}>{d(`reference.${p.method}`)}</label>
            <Input
              id="desk-reference"
              value={p.reference}
              maxLength={100}
              placeholder={d('referencePlaceholder')}
              onChange={(e) => p.onReference(e.target.value)}
              aria-describedby="desk-reference-hint"
              size="lg"
              className={FILLED}
            />
            <p id="desk-reference-hint" className="text-phone-footnote text-[rgb(var(--text-secondary))]">
              {d(isWalletMethod(p.method) ? 'referenceHintOptional' : 'referenceHint')}
            </p>
            {p.method === 'cheque' && p.chequeClears && <p className="text-phone-footnote text-[rgb(var(--text-secondary))]">{t('takePayment.counter.chequePending')}</p>}
          </div>
        )}
        {p.warning && <div className="col-span-2">{p.warning}</div>}
      </div>
      {p.error && (
        <div role="alert" className="mt-3 flex items-start gap-3 rounded-xl bg-[rgb(var(--state-danger-bg))] py-3 pl-3.5 pr-3 text-[rgb(var(--text-primary))]">
          <AlertTriangle className="mt-px h-5 w-5 flex-none text-[rgb(var(--state-danger-fg))]" aria-hidden="true" />
          <div className="flex-1">
            <b className="block font-semibold">{p.error}</b>
            <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{d('nothingRecorded')}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={p.onRetry}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {d('tryAgain')}
          </Button>
        </div>
      )}
    </section>
  )
}
