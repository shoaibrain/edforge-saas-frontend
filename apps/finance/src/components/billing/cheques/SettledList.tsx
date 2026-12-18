/** "Settled this week": what the bank answered in the last seven days, newest first. */
import { useTranslation } from '@edforge/i18n'
import { Avatar, StatusWord } from '@edforge/ui'
import type { SettledCheque } from './cheque-view'
import type { ChequeFormat } from './cheque-format'

export function SettledList({ settled, fmt }: { settled: readonly SettledCheque[]; fmt: ChequeFormat }) {
  const { t } = useTranslation('payments')
  if (settled.length === 0) return null
  return (
    <section aria-labelledby="chq-settled" className="mt-6">
      <h2 id="chq-settled" className="mb-2 text-lg font-semibold text-primary">{t('chequesPage.settled.title')}</h2>
      <ul className="m-0 list-none overflow-hidden rounded-xl bg-background-secondary p-0">
        {settled.map(({ payment: p, outcome, settled: day }) => {
          const receipt = p.receiptNumber ?? ''
          const sub =
            outcome === 'cleared'
              ? [receipt, t('chequesPage.settled.cleared', { date: fmt.day(day) })].filter(Boolean).join(' · ')
              : p.bounceReason
                ? t('chequesPage.settled.bounced', { receipt, reason: p.bounceReason })
                : t('chequesPage.settled.bouncedNoReason', { receipt })
          return (
            <li key={p.id} className="flex items-center gap-3 border-t-[0.5px] border-separator px-4 py-3 first:border-t-0">
              <Avatar size="sm" name={p.studentName} personId={p.studentId ?? undefined} personKind="student" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-primary" data-clarity-mask="true">
                  {p.studentName ?? '—'}
                  {p.gradeLevel && <span className="font-normal text-secondary"> · {fmt.grade(p.gradeLevel)}</span>}
                </span>
                <span className="block text-xs leading-4 text-secondary">{sub}</span>
              </span>
              <span className="flex flex-none items-center gap-2.5 text-sm font-semibold tabular-nums phone:flex-col phone:items-end phone:gap-1">
                {outcome === 'bounced' && <StatusWord tone="danger" form="chip" label={t('chequesPage.settled.bouncedWord')} />}
                <span data-clarity-mask="true">{fmt.money(p.amount)}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
