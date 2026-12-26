/** After Record: each receipt made, print it, send it (waiting on the backend), take another; a failed request says what was not recorded. */
import { CheckCircle2, AlertTriangle } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Link } from '@tanstack/react-router'
import { Button } from '@edforge/ui'
import type { PayResult } from './useTakePayment'
import { recordedReduction } from './counter-discount'

export function PaidPanel({ result, money, onOpen, onPrint, onSend, onAnother }: { result: PayResult; money: (n: number) => string; onOpen: (paymentId: string) => void; onPrint: (paymentId: string) => void; onSend: () => void; onAnother: () => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.paid.${key}`, o)
  const total = result.recorded.reduce((n, p) => n + p.amount, 0)
  // The server's figure, tax included: what the counter discounts took off the invoices.
  const reduced = recordedReduction(result.recorded)
  return (
    <section aria-live="polite" className="mx-auto flex w-full max-w-2xl flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] p-6">
      {result.recorded.length > 0 && (
        <h2 className="flex items-center gap-2 text-xl font-bold text-[rgb(var(--text-primary))]">
          <CheckCircle2 className="h-5 w-5 text-[rgb(var(--state-success-fg))]" aria-hidden="true" />
          {k('title', { amount: money(total), count: result.recorded.length })}
        </h2>
      )}
      {reduced > 0 && (
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('discounted', { amount: money(reduced) })}</p>
      )}
      <ul className="flex flex-col text-sm">
        {result.recorded.map((p) => (
          <li key={p.id} className="flex items-center gap-3 border-t border-[rgb(var(--border-primary)/0.35)] py-2">
            <Link
              to="/payments/$paymentId/receipt"
              params={{ paymentId: p.id }}
              search={{ recorded: true } as never}
              className="font-mono font-semibold text-[rgb(var(--tint-ink))] underline underline-offset-4 hover:no-underline"
            >
              {p.receiptNumber ?? p.id}
            </Link>
            <span className="flex-1 text-right tabular-nums">{money(p.amount)}</span>
            <Button size="sm" variant="secondary" onClick={() => onOpen(p.id)}>
              {k('open')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onPrint(p.id)}>
              {k('print')}
            </Button>
          </li>
        ))}
      </ul>
      {result.failed && (
        <p role="alert" className="flex gap-2 rounded-xl bg-[rgb(var(--state-danger-bg)/0.2)] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
          {result.failed.unsure ? t('heldPayment.partly', { count: result.failed.left }) : result.recorded.length > 0 ? k('partly', { count: result.failed.left, message: result.failed.message }) : result.failed.message}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {result.recorded.length > 0 && (
          <Button variant="secondary" onClick={onSend}>
            {k('send')}
          </Button>
        )}
        <Button onClick={onAnother}>{k('another')}</Button>
      </div>
    </section>
  )
}
