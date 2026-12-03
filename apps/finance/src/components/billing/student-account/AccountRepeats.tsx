/**
 * Fees billed to a child more than once, said before anyone takes money:
 * which fees, how many extra copies, what they still owe, and a link to
 * Review repeats for this child, which finds repeats by the same rule (a
 * once-a-year fee billed again later is one; Invoices' same-fee flag only
 * sees a fee twice in one period).
 */
import { carryName } from '@edforge/config/carried-name'
import { Link } from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import type { Repeats } from '../../../lib/finance'

export function AccountRepeats({ repeats, studentId, name, money }: { repeats: Repeats; studentId: string; name: string; money: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountPage.repeats.${key}`, o)
  if (repeats.count === 0) return null
  return (
    <section id="account-repeats" role="note" className="flex flex-wrap items-start gap-3 rounded-xl border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
      <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <b className="block">{k('title', { fees: repeats.fees.map((f) => f.name).join(', '), count: repeats.count })}</b>
        {repeats.owed > 0 ? k('body', { amount: money(repeats.owed) }) : k('bodyPaid')}
      </span>
      <Link to="/invoices/repeats" search={{ studentId }} state={carryName(name)} className="font-semibold underline">
        {k('review', { count: repeats.count })}
      </Link>
    </section>
  )
}
