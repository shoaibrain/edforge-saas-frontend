/**
 * The family on an account page: each brother or sister with what they owe
 * (linked to their account), the family's total, and its agreement in force.
 */
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import type { FamilySummaryResponse } from '@edforge/types'

export function AccountFamily({ summary, studentId, money }: { summary: FamilySummaryResponse; studentId: string; money: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountPage.family.${key}`, o)
  // A reply without its members is not a family summary: show nothing rather than crash.
  if (!Array.isArray(summary.members)) return null
  // The family total only when the server gave one; never a stand-in 0.
  const total = typeof summary.totals?.balance === 'number' ? summary.totals.balance : null
  return (
    <section aria-labelledby="account-family" className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <h2 id="account-family" className="flex-1 text-sm font-semibold text-[rgb(var(--text-primary))]">{k('title', { name: summary.familyName })}</h2>
        {total !== null && <span className="text-sm font-semibold tabular-nums text-[rgb(var(--text-primary))]">{money(total)}</span>}
      </div>
      <ul>
        {summary.members.map((m) => (
          <li key={m.studentId} className="flex justify-between gap-3 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm first:border-t-0">
            {m.studentId === studentId ? (
              <span className="font-semibold text-[rgb(var(--text-primary))]">{m.studentName} <span className="font-normal text-[rgb(var(--text-tertiary))]">{k('this')}</span></span>
            ) : (
              <Link to="/accounts/$studentId" params={{ studentId: m.studentId }} className="font-semibold text-[rgb(var(--tint-ink))] hover:underline">{m.studentName}</Link>
            )}
            <span className="tabular-nums text-[rgb(var(--text-secondary))]">{m.balance > 0 ? money(m.balance) : k('nothing')}</span>
          </li>
        ))}
      </ul>
      {summary.agreement && (
        <Link to="/agreements/$agreementId" params={{ agreementId: summary.agreement.id }} className="block border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--background-tertiary))]">
          {k('agreement', { title: summary.agreement.title })}
        </Link>
      )}
    </section>
  )
}
