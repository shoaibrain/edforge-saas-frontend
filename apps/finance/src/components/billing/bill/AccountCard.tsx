/** One student's account at a glance: owes now, how many invoices are late, when they last paid. Links to the account. */
import { carryName } from '@edforge/config/carried-name'
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'

export interface AccountCardProps {
  studentId: string
  name: string
  sub: string
  owes: number | null
  late: number | null
  lastPaid: string | null
  money: (n: number) => string
}

export function AccountCard({ studentId, name, sub, owes, late, lastPaid, money }: AccountCardProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.account.${key}`, o)
  const figure = 'text-base font-bold tabular-nums text-[rgb(var(--text-primary))]'
  return (
    <section aria-label={k('label', { name })} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-[rgb(var(--crayon-teal-soft)/0.5)] px-5 py-4">
      <Avatar decorative name={name} src={personPicture('student', studentId)} size="lg" />
      <div className="min-w-0 flex-1">
        <Link
          to="/accounts/$studentId"
          params={{ studentId }}
          state={carryName(name)}
          className="text-base font-bold text-[rgb(var(--text-primary))] hover:underline"
        >
          {name}
        </Link>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{sub}</p>
      </div>
      <dl className="flex gap-6">
        <div>
          <dt className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{k('owes')}</dt>
          <dd className={figure}>{owes === null ? '—' : money(owes)}</dd>
        </div>
        <div>
          <dt className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{k('late')}</dt>
          <dd>
            {late === null ? (
              '—'
            ) : late > 0 ? (
              <Link
                to="/accounts/$studentId"
                params={{ studentId }}
                search={{ tab: 'invoices' }}
                state={carryName(name)}
                className="text-base font-bold text-[rgb(var(--state-danger-fg))] hover:underline"
              >
                {k('lateCount', { count: late })}
              </Link>
            ) : (
              <span className={figure}>{k('none')}</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{k('lastPaid')}</dt>
          <dd className={figure}>{lastPaid ?? k('never')}</dd>
        </div>
      </dl>
    </section>
  )
}
