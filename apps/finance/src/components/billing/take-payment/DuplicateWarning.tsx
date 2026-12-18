/** A payment for the same payer in the last ten minutes, above the money: take it again only for a second payment. */
import { AlertTriangle } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import type { Payment } from '@edforge/types'

export function DuplicateWarning({ duplicate, from, money, time, onOpen }: { duplicate: { payment: Payment; minutes: number }; from: string; money: (n: number) => string; time: (iso: string) => string; onOpen: (paymentId: string) => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.duplicate.${key}`, o)
  const { payment, minutes } = duplicate
  const receipt = payment.receiptNumber ?? ''
  return (
    <div role="alert" className="mt-3 flex items-start gap-2.5 rounded-xl bg-[rgb(var(--state-warning-bg))] px-3.5 py-3 text-sm text-[rgb(var(--text-primary))]">
      <AlertTriangle className="mt-px h-5 w-5 flex-none text-[rgb(var(--state-warning-fg))]" aria-hidden="true" />
      <div>
        <b className="block">{minutes < 1 ? k('justNow') : k('title', { count: minutes })}</b>
        {k('body', { name: from, amount: money(payment.amount), time: time(payment.createdAt), receipt })}{' '}
        {receipt && (
          <button type="button" className="font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={() => onOpen(payment.id)}>
            {k('open', { receipt })}
          </button>
        )}
      </div>
    </div>
  )
}
