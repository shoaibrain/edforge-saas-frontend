/**
 * The receipt beside the form: the paper fills in as bills are ticked and the
 * amount changes, and under it the bar that takes the money ("Take NPR 6,300",
 * "Take it again" after a payment in the last ten minutes). Until the payment
 * can be taken the button is muted and says what is missing.
 */
import { useId } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button, cn } from '@edforge/ui'

interface PaperLine {
  key: string
  label: string
  amount: number
}

export interface ReceiptPaperProps {
  receiptNumber?: string | null
  dateLabel: string
  dateSub?: string
  from?: string
  student: string
  grade?: string
  lines: readonly PaperLine[]
  total: number
  words: string
  method: string
  /** The wallet, QR or bank reference, printed beside the method so it matches the statement. */
  reference?: string
  receivedBy?: string
  balance: number
  paid?: boolean
  /** Taken offline (F-5b): the number comes when the payment is sent. */
  queued?: boolean
  money: (n: number) => string
}

export function ReceiptPaper(p: ReceiptPaperProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.paper.${key}`, o)
  const muted = /* allow-hardcoded-color, guardrail-allow style/colour-literal: ink on the white paper */ 'text-black/70'
  return (
    <div aria-label={k('label')} role="group" className={/* allow-hardcoded-color, guardrail-allow style/colour-literal: printed paper, white in both themes */ 'rounded-lg bg-white px-7 pb-6 pt-7 text-phone-footnote leading-4.75 text-black/85 shadow-md'}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={muted}>{k('receipt')}</p>
          <b className="font-mono">{p.receiptNumber ?? k(p.queued ? 'numberWhenSent' : 'numberLater')}</b>
        </div>
        <div className="text-right">
          <p className={muted}>{k('date')}</p>
          <b>{p.dateLabel}</b>
          {p.dateSub && <p className={cn(muted, 'text-xs')}>{p.dateSub}</p>}
        </div>
      </div>
      {p.paid && <span className="mt-3 inline-block rounded-md border-[1.5px] border-current px-2 text-xs font-bold text-[rgb(var(--state-success-fg))]">{k('paid')}</span>}
      <p className={cn(muted, 'mt-4')}>{k('from')}</p>
      <p className="mb-3">
        {p.from ? (
          <>
            <b>{p.from}</b> {k('for')} <b>{p.student}</b>
          </>
        ) : (
          <b>{p.student}</b>
        )}
        {p.grade ? `, ${p.grade}` : ''}
      </p>
      {p.lines.map((l) => (
        <div key={l.key} className={/* allow-hardcoded-color, guardrail-allow style/colour-literal: rule on the white paper */ 'flex justify-between gap-3 border-b border-black/10 py-1.75 tabular-nums'}>
          <span>{l.label}</span>
          <span>{p.money(l.amount)}</span>
        </div>
      ))}
      <div className="flex justify-between gap-3 pt-3 text-base font-bold tabular-nums">
        <span>{k('total')}</span>
        <span>{p.money(p.total)}</span>
      </div>
      <p className={cn(muted, 'mt-1.5')}>{[p.words, p.method, p.reference].filter(Boolean).join(' · ')}</p>
      <div className={cn(muted, 'mt-7 flex justify-between gap-3')}>
        <span>{p.receivedBy ? k('by', { name: p.receivedBy }) : ''}</span>
        <span>{k('balance', { amount: p.money(p.balance) })}</span>
      </div>
    </div>
  )
}

export interface TakeBarProps {
  summary: string
  label: string
  blocked: string | null
  busy: boolean
  onTake: () => void
}

export function TakeBar({ summary, label, blocked, busy, onTake }: TakeBarProps) {
  const id = useId()
  return (
    <div data-save-bar="" className="ef-glass mt-3 flex flex-col gap-3 rounded-2xl p-3.5">
      <p className="text-sm text-[rgb(var(--text-secondary))]">{summary}</p>
      <Button
        size="lg"
        variant={blocked ? 'secondary' : 'primary'}
        isLoading={busy}
        disabled={busy}
        aria-describedby={blocked ? id : undefined}
        onClick={() => !blocked && onTake()}
        className="min-h-12 w-full"
      >
        {blocked ?? label}
      </Button>
      {blocked && <span id={id} className="sr-only">{blocked}</span>}
    </div>
  )
}
