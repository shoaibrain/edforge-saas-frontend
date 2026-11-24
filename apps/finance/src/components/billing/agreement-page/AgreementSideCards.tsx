/**
 * Two side cards: the payments that landed on the invoices it priced, and
 * what to do next.
 */
import { Link } from '@tanstack/react-router'
import { AlertCircle, CalendarClock, CheckCircle2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { dayLabel, paymentMethod, type CalendarKind } from '../../../lib/finance'
import type { AgreementPayment, NextStep } from './page-model'

const CARD = 'overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]'

export function AgreementPayments({ payments, read, money, calendar, lang }: {
  payments: AgreementPayment[]
  /** The payments read: still loading, failed, or short of some children who could not be looked up. */
  read: { loading: boolean; failed: boolean; onRetry: () => void; missing: number }
  money: (n: number) => string
  calendar: CalendarKind
  lang: 'en' | 'ne'
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`agreementPage.${key}`, o)
  return (
    <section aria-labelledby="ag-pay" className={CARD}>
      <h2 id="ag-pay" className="border-b border-[rgb(var(--border-secondary))] px-4 py-3 text-base font-bold text-[rgb(var(--text-primary))]">{k('payments.title')}</h2>
      {read.loading ? (
        <p role="status" className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{k('payments.loading')}</p>
      ) : read.failed ? (
        <p role="alert" className="px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          {k('payments.failed')}{' '}
          <button type="button" className="font-semibold underline" onClick={read.onRetry}>{k('payments.retry')}</button>
        </p>
      ) : payments.length === 0 ? (
        <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{k('payments.none')}</p>
      ) : (
        <ul className="text-sm">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 border-t border-[rgb(var(--border-secondary))] px-4 py-2.5 first:border-t-0">
              <span className="min-w-0">
                <span className="block text-[rgb(var(--text-primary))]">{dayLabel(p.at, calendar, lang)}</span>
                <Link to="/payments/$paymentId/receipt" params={{ paymentId: p.id }} className="block truncate font-mono text-xs text-[rgb(var(--crayon-teal-ink))] hover:underline">
                  {p.receiptNumber ?? k('payments.receipt')}
                </Link>
              </span>
              <span className="text-right">
                <b className="block tabular-nums text-[rgb(var(--text-primary))]">{money(p.amount)}</b>
                <span className="text-xs text-[rgb(var(--text-secondary))]">{t(`paymentsMonth.methods.${paymentMethod(p.method)}`)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {!read.loading && !read.failed && read.missing > 0 && (
        <p className="border-t border-[rgb(var(--border-secondary))] px-4 py-2.5 text-xs text-[rgb(var(--text-secondary))]">{k('payments.missing', { count: read.missing })}</p>
      )}
    </section>
  )
}

export function AgreementNext({ steps, money, calendar, lang }: { steps: NextStep[]; money: (n: number) => string; calendar: CalendarKind; lang: 'en' | 'ne' }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`agreementPage.${key}`, o)
  if (steps.length === 0) return null
  return (
    <section aria-labelledby="ag-next" className={CARD}>
      <h2 id="ag-next" className="border-b border-[rgb(var(--border-secondary))] px-4 py-3 text-base font-bold text-[rgb(var(--text-primary))]">{k('next.title')}</h2>
      <ul className="flex flex-col gap-3 px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
        {steps.map((s, i) => {
          const [Icon, tone, text] =
            s.kind === 'collect'
              ? [AlertCircle, 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]', s.student ? k('next.collectOne', { amount: money(s.amount), name: s.student }) : k('next.collect', { amount: money(s.amount) })]
              : s.kind === 'bill'
                ? [AlertCircle, 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]', k('next.bill', { amount: money(s.amount) })]
                : s.kind === 'billed'
                  ? [CheckCircle2, 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]', k('next.billed')]
                  : s.kind === 'ends'
                    ? [CalendarClock, 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]', k('next.ends', { date: dayLabel(s.on, calendar, lang), count: s.daysLeft })]
                    : s.kind === 'runs'
                      ? [CalendarClock, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]', k('next.runs', { date: dayLabel(s.on, calendar, lang) })]
                      : [CalendarClock, 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]', k('next.approve')]
          return (
            <li key={i} className="grid grid-cols-[28px_minmax(0,1fr)] items-start gap-2.5">
              <span className={`grid h-7 w-7 place-items-center rounded-lg ${tone}`} aria-hidden="true">
                <Icon className="h-4 w-4" />
              </span>
              <span className="pt-1 text-[rgb(var(--text-primary))]">{text}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
